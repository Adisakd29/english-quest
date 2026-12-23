/*
  IPA Quest — ตัวสร้างแบบฝึก 12 รูปแบบ (ฝั่งเซิร์ฟเวอร์ · เฉลยไม่ถูกส่งให้หน้าเว็บ)
    listen     Listen & Choose   ฟังคำ (เสียงอ่านของอุปกรณ์ตามสำเนียงที่เลือก) แล้วเลือกคำ — ตัวเลือกต่างกันที่เสียงเป้าหมาย
    sym2word   Symbol to Word    เห็นสัญลักษณ์ แล้วเลือกคำที่มีเสียงนั้น — ตัวลวงมีเสียงที่มักสับสนแทน
    word2ipa   Word to IPA       เห็นคำ แล้วเลือก IPA ที่ถูก — ตัวลวง = เปลี่ยน 1 หน่วยเสียงเป็นเสียงที่มักสับสน
    ipa2word   (IPA Decoder)     อ่าน IPA แล้วเลือกคำ — ตัวลวง = คำที่เสียงต่างกัน 1–2 หน่วย
    soundmatch Sound Matching    ฟังเสียงเดี่ยว (ไฟล์เสียงที่ผู้ดูแลอนุมัติ) แล้วเลือกสัญลักษณ์
    pair       Minimal Pairs     ฟัง 1 คำจากคู่ แล้วเลือกว่าเป็นคำไหน
    odd        Odd One Out       4 คำ เลือกคำที่ "ไม่มี" เสียงเป้าหมาย
    build      IPA Builder       เรียงชิ้นสัญลักษณ์ให้เป็น IPA ของคำ (มีชิ้นลวง 2 ชิ้น)
    dictation  IPA Dictation     ฟังคำ (ไม่เห็นตัวสะกด) แล้วเรียง IPA
    speak      Speak the Sound   อัดเสียงตัวเองพูดเสียง/คำ แล้วฟังเทียบ (ทักษะพูด · ไม่นับคะแนนความรู้)
    read       Read Aloud        อ่านออกเสียงจาก IPA (ทักษะพูด)
    stress     Stress Challenge  เลือกพยางค์ที่ออกเสียงเน้น
    shadow     Shadowing         ฟังประโยคแล้วพูดตาม (ทักษะพูด)
  ชนิดเสริม: count (นับจำนวนเสียงในคำ) · weak (พยางค์ที่ลดรูปเป็น /ə/) · mcq (ข้อเขียนจากคลังบทเรียนที่ผู้ดูแลอนุมัติ)
  ทุกข้อมี key คงที่ (ใช้กันรับ EXP ซ้ำ + สถิติข้อผิด) · skill = knowledge | listening | speaking · tags = เสียงที่เกี่ยวข้อง
  เกณฑ์ตัวลวง: ไม่มีตัวเลือกซ้ำ · ไม่มีคำพ้องเสียง · คำตอบถูกมีข้อเดียว (ตรวจกับทุกรูปออกเสียงที่ยอมรับ)
*/
'use strict';
const crypto = require('crypto');
const L = require('./lexicon');
const { isVowel } = require('./phon');

const rand = (n) => crypto.randomInt(n);
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i -= 1) { const j = rand(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const pick = (a) => (a && a.length ? a[rand(a.length)] : undefined);
const KEYS = ['a', 'b', 'c', 'd', 'e'];
const LV = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
const lvOk = (w, max) => !max || (w.cefr && LV[w.cefr] <= LV[max]);
const slash = (s) => `/${s}/`;

function opts(list, rightIdx) {
  const keys = KEYS.slice(0, list.length);
  return { options: list.map((text, i) => ({ key: keys[i], text })), answer: keys[rightIdx] };
}
const PH = require('./content/phonemes');
const ALL_SOUNDS = [...PH.V, ...PH.D, ...PH.C];
const confusables = (id) => {
  const s = ALL_SOUNDS.find((x) => x.id === id); const out = new Set(s ? s.confuse : []);
  for (const x of ALL_SOUNDS) if ((x.confuse || []).includes(id)) out.add(x.id);
  return [...out];
};
const symOrNull = (accent, id) => L.symOf(accent, id);
const ctxWord = (w) => ({ word: w.word, ipa: w.ipa, th: w.th, cefr: w.cefr });

/* ------------------------------------------------------------------ helpers */
function wordsWith(ctx, id, { maxLevel = 'B1', minUnits = 2, maxUnits = 8, needTh = true, stressedOnly = false } = {}) {
  const ix = L.index(ctx.accent);
  return (ix.bySound.get(id) || []).filter((w) => (!needTh || w.th) && !ctx.used.has(w.word) && lvOk(w, maxLevel) && w.units.length >= minUnits && w.units.length <= maxUnits
      && L.hasSoundAll(ctx.accent, w, id) && (!stressedOnly || stressedHas(w, id, ctx.accent)));
}
function stressedHas(w, id, accent) {
  if (w.nuclei <= 1) return true;
  const nucs = w.units.map((u, i) => (isVowel(u) ? i : -1)).filter((i) => i >= 0);
  const [a, b] = sylRange(w, w.stress);
  void nucs;
  return w.units.slice(a, b + 1).some((u) => L.UNIT2ID[accent].get(u) === id);
}
function sylRange(w, k) {
  // ช่วงหน่วยเสียงของพยางค์ k (จาก syl ที่เป็นข้อความ)
  let pos = 0;
  for (let i = 0; i < w.syl.length; i += 1) {
    const n = unitsCount(w.syl[i], w.units, pos);
    if (i === k) return [pos, pos + n - 1];
    pos += n;
  }
  return [0, w.units.length - 1];
}
function unitsCount(text, units, from) {
  let acc = ''; let n = 0;
  while (from + n < units.length && acc.length < text.length) { acc += units[from + n]; n += 1; }
  return n;
}
function editDist(a, b) {
  const m = a.length; const k = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(k).fill(0)]);
  for (let j = 1; j <= k; j += 1) d[0][j] = j;
  for (let i = 1; i <= m; i += 1) for (let j = 1; j <= k; j += 1) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][k];
}
/** คำที่เสียงใกล้ w (ต่างกัน 1–2 หน่วย) ไม่ใช่คำพ้องเสียง · prefer: ต่างที่เสียงเป้าหมาย */
function nearWords(ctx, w, n, focusId) {
  const ix = L.index(ctx.accent); const homo = L.homophones(ix, w);
  const cand = [];
  for (const x of ix.words) {
    if (x === w || homo.has(x.word) || x.supp || !x.th || Math.abs(x.units.length - w.units.length) > 1) continue;
    if ([...x.keys].some((k) => w.keys.has(k))) continue;
    const d = editDist(x.units, w.units); if (d > 2 || d === 0) continue;
    const focus = focusId && w.ids.includes(focusId) && !x.ids.includes(focusId) ? -1 : 0;
    cand.push([x, d + focus + (LV[x.cefr] || 6) * 0.05]);
  }
  cand.sort((a, b) => a[1] - b[1] || rand(3) - 1);
  const out = []; const seen = new Set();
  for (const [x] of cand) { if (out.length >= n) break; if (seen.has(x.word)) continue; seen.add(x.word); out.push(x); }
  return out;
}
const unitIdsDesc = (accent, units) => units.map((u) => L.UNIT2ID[accent].get(u) || u);

/** แทนหน่วยที่ i ด้วยหน่วยของเสียงที่สับสนได้ → IPA ลวง (ตรวจไม่ตรงทุกรูปที่ยอมรับ) */
function swapVariants(ctx, w, preferId, n) {
  const a = ctx.accent; const out = [];
  const positions = w.units.map((_, i) => i).sort((x, y) => (w.ids[y] === preferId) - (w.ids[x] === preferId) || rand(3) - 1);
  for (const i of positions) {
    const id = w.ids[i]; if (!id) continue;
    for (const cid of shuffle(confusables(id))) {
      const sym = symOrNull(a, cid); if (!sym) continue;
      const units = w.units.slice(); units[i] = sym;
      const key = units.join('');
      if (w.keys.has(key) || out.some((o) => o.key === key)) continue;
      out.push({ key, units, i, from: id, to: cid });
      if (out.length >= n * 3) break;
    }
  }
  // ให้มีตัวที่เปลี่ยนเสียงเป้าหมายก่อน แต่ไม่เกินครึ่ง
  const own = out.filter((o) => o.from === preferId); const rest = shuffle(out.filter((o) => o.from !== preferId));
  return [...shuffle(own).slice(0, Math.ceil(n / 2)), ...rest, ...own.slice(Math.ceil(n / 2))].slice(0, n);
}
function renderUnits(w, units) {
  // ใส่เครื่องหมายเน้นที่ตำแหน่งเดิม (นับตามพยางค์ของคำจริง)
  if (w.syl.length <= 1) return slash(units.join(''));
  let out = ''; let pos = 0;
  w.syl.forEach((text, k) => {
    const n = unitsCount(text, w.units, pos);
    if (k === w.stress) out += 'ˈ'; else if (w.sec.includes(k)) out += 'ˌ';
    out += units.slice(pos, pos + n).join(''); pos += n;
  });
  return slash(out);
}
const nameOf = (accent, id) => { const s = L.soundOf(accent, id); return s ? slash(s.sym) : id; };

/* ------------------------------------------------------------------ generators */
const G = {};

G.listen = (ctx, p) => {
  if (!ctx.caps.tts) return null;
  const id = p.sound || pick(p.sounds || []);
  const pool = shuffle(wordsWith(ctx, id, { maxLevel: p.maxLevel || 'B1', stressedOnly: true }));
  for (const w of pool.slice(0, 12)) {
    const near = nearWords(ctx, w, 3, id);
    if (near.length < 2) continue;
    const order = shuffle([w, ...near.slice(0, 3)]);
    ctx.used.add(w.word);
    return { type: 'listen', skill: 'listening', key: `listen:${ctx.accent}:${w.word}`, tags: [id], say: w.word,
      prompt: 'ฟังแล้วเลือกคำที่ได้ยิน', ...opts(order.map((x) => x.word), order.indexOf(w)),
      reveal: { words: order.map(ctxWord), target: w.word },
      explain: `คำที่ได้ยินคือ ${w.word} ${w.ipa} — ตัวเลือกอื่นเสียงต่างกัน: ${order.filter((x) => x !== w).map((x) => `${x.word} ${x.ipa}`).join(' · ')}` };
  }
  return null;
};

G.sym2word = (ctx, p) => {
  const id = p.sound || pick(p.sounds || []);
  const sym = symOrNull(ctx.accent, id); if (!sym) return null;
  const ix = L.index(ctx.accent);
  const conf = confusables(id).filter((c) => symOrNull(ctx.accent, c));
  const pool = shuffle(wordsWith(ctx, id, { maxLevel: p.maxLevel || 'A2', maxUnits: 6 }));
  for (const w of pool.slice(0, 8)) {
    const ds = [];
    for (const c of shuffle(conf)) {
      const cands = shuffle((ix.bySound.get(c) || []).filter((x) => x.th && !x.supp && lvOk(x, 'B1') && x.units.length <= 6 && !ctx.used.has(x.word)
        && L.lacksSoundAll(ctx.accent, x, id) && !ds.includes(x)));
      if (cands[0]) ds.push(cands[0]);
      if (ds.length >= 3) break;
    }
    while (ds.length < 3) {
      const x = pick(ix.words.filter((y) => y.th && lvOk(y, 'A2') && y.units.length <= 5 && L.lacksSoundAll(ctx.accent, y, id) && !ds.includes(y) && y !== w));
      if (!x) break; ds.push(x);
    }
    if (ds.length < 3) continue;
    const order = shuffle([w, ...ds]);
    ctx.used.add(w.word);
    return { type: 'sym2word', skill: 'knowledge', key: `sym2word:${ctx.accent}:${id}:${w.word}`, tags: [id], symbol: slash(sym),
      prompt: `คำไหนมีเสียง ${slash(sym)}`, ...opts(order.map((x) => x.word), order.indexOf(w)),
      reveal: { words: order.map(ctxWord), target: w.word },
      explain: `${w.word} ${w.ipa} มีเสียง ${slash(sym)} — ${ds.map((x) => `${x.word} ${x.ipa}`).join(' · ')} ไม่มีเสียงนี้` };
  }
  return null;
};

G.word2ipa = (ctx, p) => {
  const id = p.sound || (p.sounds ? pick(p.sounds) : null);
  const pool = id ? wordsWith(ctx, id, { maxLevel: p.maxLevel || 'B1', minUnits: p.minUnits || 2, maxUnits: p.maxUnits || 8 })
    : L.index(ctx.accent).words.filter((w) => w.th && !ctx.used.has(w.word) && lvOk(w, p.maxLevel || 'B1') && filterWord(w, p));
  for (const w of shuffle(pool).slice(0, 10)) {
    const bad = swapVariants(ctx, w, id || w.ids[rand(w.ids.length)], 3);
    if (bad.length < 3) continue;
    const list = [w.ipa, ...bad.map((b) => renderUnits(w, b.units))];
    if (new Set(list).size !== list.length) continue;
    const order = shuffle(list.map((t, i) => ({ t, i })));
    ctx.used.add(w.word);
    return { type: 'word2ipa', skill: 'knowledge', key: `word2ipa:${ctx.accent}:${w.word}`, tags: id ? [id] : [...new Set(w.ids.filter(Boolean))].slice(0, 3),
      word: w.word, th: w.th, say: w.word, prompt: 'เลือก IPA ที่ถูกต้องของคำนี้', ...opts(order.map((o) => o.t), order.findIndex((o) => o.i === 0)),
      reveal: { target: ctxWord(w) },
      explain: `${w.word} = ${w.ipa} · ${bad.map((b) => `${renderUnits(w, b.units)} เปลี่ยน ${nameOf(ctx.accent, b.from)} เป็น ${nameOf(ctx.accent, b.to)}`).join(' · ')}` };
  }
  return null;
};

function filterWord(w, p) {
  if (p.minUnits && w.units.length < p.minUnits) return false;
  if (p.maxUnits && w.units.length > p.maxUnits) return false;
  if (p.syl && (w.nuclei < p.syl[0] || w.nuclei > p.syl[1])) return false;
  if (p.has && !p.has.some((id) => w.ids.includes(id))) return false;
  if (p.cluster && !hasCluster(w)) return false;
  if (p.diph && !w.ids.some((id) => ['ey', 'ay', 'oy', 'aw', 'ow', 'ir', 'eir', 'ur'].includes(id))) return false;
  if (p.long && !w.ids.some((id) => ['iy', 'aa', 'ao', 'uw', 'er'].includes(id))) return false;
  if (p.schwa && !w.ids.includes('schwa')) return false;
  if (p.rWord && !w.word.includes('r')) return false;
  if (p.cefr && !p.cefr.includes(w.cefr)) return false;
  return true;
}
const hasCluster = (w) => { for (let i = 0; i < w.units.length - 1; i += 1) if (!isVowel(w.units[i]) && !isVowel(w.units[i + 1])) return true; return false; };

G.ipa2word = (ctx, p) => {
  const ix = L.index(ctx.accent);
  const id = p.sound || (p.sounds ? pick(p.sounds) : null);
  const pool = id ? wordsWith(ctx, id, { maxLevel: p.maxLevel || 'B1', maxUnits: p.maxUnits || 8 })
    : ix.words.filter((w) => w.th && !w.supp && !ctx.used.has(w.word) && lvOk(w, p.maxLevel || 'B1') && filterWord(w, p));
  for (const w of shuffle(pool).slice(0, 12)) {
    const near = nearWords(ctx, w, 3, id);
    if (near.length < 3) continue;
    const order = shuffle([w, ...near]);
    ctx.used.add(w.word);
    return { type: 'ipa2word', skill: 'knowledge', key: `ipa2word:${ctx.accent}:${w.word}`, tags: id ? [id] : [...new Set(w.ids.filter(Boolean))].slice(0, 3),
      ipa: w.ipa, prompt: 'อ่าน IPA แล้วเลือกคำ', ...opts(order.map((x) => x.word), order.indexOf(w)),
      reveal: { words: order.map(ctxWord), target: w.word },
      explain: `${w.ipa} คือ ${w.word}${w.th ? ` (${w.th})` : ''} · ${near.map((x) => `${x.word} = ${x.ipa}`).join(' · ')}` };
  }
  return null;
};

G.soundmatch = (ctx, p) => {
  const id = p.sound || pick(p.sounds || []);
  if (!ctx.caps.audio || !ctx.audioOk(id)) return null;
  const sym = symOrNull(ctx.accent, id); if (!sym) return null;
  const conf = shuffle(confusables(id).filter((c) => symOrNull(ctx.accent, c)));
  const kindOf = (x) => (L.soundOf(ctx.accent, x) || {}).kind;
  const same = shuffle(L.SOUNDS[ctx.accent].filter((s) => s.id !== id && s.kind === kindOf(id) && !conf.includes(s.id)).map((s) => s.id));
  const ds = [...conf, ...same].slice(0, 3);
  if (ds.length < 3) return null;
  const order = shuffle([id, ...ds]);
  return { type: 'soundmatch', skill: 'listening', key: `soundmatch:${ctx.accent}:${id}:${ctx.n++}`, tags: [id], audio: id,
    prompt: 'ฟังเสียงเดี่ยว แล้วเลือกสัญลักษณ์', ...opts(order.map((x) => slash(symOrNull(ctx.accent, x))), order.indexOf(id)),
    explain: `เสียงที่ได้ยินคือ ${slash(sym)} — ฟังซ้ำเทียบกับ ${ds.map((x) => slash(symOrNull(ctx.accent, x))).join(' ')}` };
};

G.pair = (ctx, p) => {
  if (!ctx.caps.tts) return null;
  const ix = L.index(ctx.accent);
  const k = (p.contrast || []).slice().sort().join('|');
  const list = shuffle((ix.pairs.get(k) || []).filter((x) => !ctx.usedPairs.has(`${x.a.word}|${x.b.word}`)));
  const cand = list.find((x) => (!x.a.cefr || LV[x.a.cefr] <= 4) && (!x.b.cefr || LV[x.b.cefr] <= 4)) || list[0];
  if (!cand) return null;
  ctx.usedPairs.add(`${cand.a.word}|${cand.b.word}`);
  const target = rand(2) ? cand.a : cand.b; const order = shuffle([cand.a, cand.b]);
  const sa = nameOf(ctx.accent, cand.sa); const sb = nameOf(ctx.accent, cand.sb);
  return { type: 'pair', skill: 'listening', key: `pair:${ctx.accent}:${target.word}:${(target === cand.a ? cand.b : cand.a).word}`, tags: [cand.sa, cand.sb], say: target.word,
    contrast: [sa, sb], prompt: `ฟังแล้วเลือกคำ (${sa} หรือ ${sb})`, ...opts(order.map((x) => x.word), order.indexOf(target)),
    reveal: { words: order.map(ctxWord), target: target.word },
    explain: `ได้ยิน ${target.word} ${target.ipa} · อีกคำคือ ${(target === cand.a ? cand.b : cand.a).word} ${(target === cand.a ? cand.b : cand.a).ipa} ต่างกันที่ ${sa} กับ ${sb}` };
};

G.odd = (ctx, p) => {
  const id = p.sound || (p.contrast ? pick(p.contrast) : pick(p.sounds || []));
  const sym = symOrNull(ctx.accent, id); if (!sym) return null;
  const ix = L.index(ctx.accent);
  const conf = (p.contrast ? p.contrast.filter((x) => x !== id) : confusables(id)).filter((c) => symOrNull(ctx.accent, c));
  const have = shuffle(wordsWith(ctx, id, { maxLevel: 'A2', maxUnits: 6 })).slice(0, 3);
  if (have.length < 3) return null;
  for (const c of shuffle(conf)) {
    const odd = shuffle((ix.bySound.get(c) || []).filter((x) => x.th && !x.supp && lvOk(x, 'B1') && x.units.length <= 6 && L.lacksSoundAll(ctx.accent, x, id) && !ctx.used.has(x.word)))[0];
    if (!odd) continue;
    const order = shuffle([...have, odd]);
    have.forEach((x) => ctx.used.add(x.word)); ctx.used.add(odd.word);
    return { type: 'odd', skill: 'knowledge', key: `odd:${ctx.accent}:${id}:${odd.word}`, tags: [id, c],
      prompt: `คำไหน "ไม่มี" เสียง ${slash(sym)}`, symbol: slash(sym), ...opts(order.map((x) => `${x.word}  ${x.ipa}`), order.indexOf(odd)),
      showIpa: Boolean(p.showIpa), reveal: { words: order.map(ctxWord), target: odd.word },
      explain: `${odd.word} ${odd.ipa} ใช้ ${nameOf(ctx.accent, c)} แทน · ${have.map((x) => `${x.word} ${x.ipa}`).join(' · ')} มี ${slash(sym)}` };
  }
  return null;
};

function buildQ(ctx, p, type) {
  const ix = L.index(ctx.accent);
  const id = p.sound || (p.sounds ? pick(p.sounds) : null);
  const pool = id ? wordsWith(ctx, id, { maxLevel: p.maxLevel || 'A2', minUnits: 3, maxUnits: p.maxUnits || 6 })
    : ix.words.filter((w) => w.th && !w.supp && !ctx.used.has(w.word) && lvOk(w, p.maxLevel || 'A2') && w.units.length >= 3 && w.units.length <= (p.maxUnits || 6) && filterWord(w, p));
  for (const w of shuffle(pool).slice(0, 8)) {
    const extra = [];
    for (const i of shuffle(w.units.map((_, k) => k))) {
      for (const c of shuffle(confusables(w.ids[i] || ''))) {
        const sym = symOrNull(ctx.accent, c);
        if (sym && !w.units.includes(sym) && !extra.includes(sym)) { extra.push(sym); break; }
      }
      if (extra.length >= 2) break;
    }
    if (extra.length < 2) continue;
    // ชิ้นที่ซ้ำในคำ (เช่น /n/ 2 ตัว) ให้มีจำนวนเท่าที่ใช้จริง
    const tiles = shuffle([...w.units, ...extra]).map((t, i) => ({ id: `t${i}`, text: t }));
    ctx.used.add(w.word);
    const accept = w.allUnits.map((u) => u.join(' '));
    return { type, skill: type === 'dictation' ? 'listening' : 'knowledge', key: `${type}:${ctx.accent}:${w.word}`, tags: id ? [id] : [...new Set(w.ids.filter(Boolean))].slice(0, 3),
      ...(type === 'dictation' ? { say: w.word, prompt: 'ฟังคำ แล้วเรียงสัญลักษณ์ IPA ให้ถูก (ไม่ต้องใส่เครื่องหมายเน้น)' } : { word: w.word, th: w.th, prompt: 'เรียงสัญลักษณ์ IPA ของคำนี้ (ไม่ต้องใส่เครื่องหมายเน้น)' }),
      tiles, slots: w.units.length, answerSeq: accept, reveal: { target: ctxWord(w) },
      explain: `${w.word} = ${w.ipa} · ชิ้นลวง: ${extra.map(slash).join(' ')}` };
  }
  return null;
}
G.build = (ctx, p) => buildQ(ctx, p, 'build');
G.dictation = (ctx, p) => (ctx.caps.tts ? buildQ(ctx, p, 'dictation') : null);

G.stress = (ctx, p) => {
  const ix = L.index(ctx.accent);
  const pool = ix.words.filter((w) => w.th && !w.supp && !ctx.used.has(w.word) && w.nuclei >= (p.syl ? p.syl[0] : 2) && w.nuclei <= (p.syl ? p.syl[1] : 4)
    && w.syl.length === w.nuclei && !w.hiatus && w.stress >= 0 && lvOk(w, p.maxLevel || 'B2') && (!p.pos || (w.pos.length === 1 && w.pos[0] === p.pos))
    && (!p.suffix || p.suffix.some((s) => w.word.endsWith(s))) && (!p.stressAt || p.stressAt(w)));
  for (const w of shuffle(pool).slice(0, 6)) {
    ctx.used.add(w.word);
    const list = w.syl.map((s, i) => `พยางค์ที่ ${i + 1}: /${s}/`);
    return { type: 'stress', skill: 'knowledge', key: `stress:${ctx.accent}:${w.word}`, tags: ['stress'], word: w.word, th: w.th, say: w.word,
      ipaPlain: slash(w.units.join('')), prompt: `คำนี้เน้นพยางค์ไหน`, ...opts(list, w.stress),
      reveal: { target: ctxWord(w) }, explain: `${w.word} ${w.ipa} — เครื่องหมาย ˈ อยู่หน้าพยางค์ที่ ${w.stress + 1} (/${w.syl[w.stress]}/)${p.ruleTh ? ` · ${p.ruleTh}` : ''}` };
  }
  return null;
};

G.weak = (ctx, p) => {
  const ix = L.index(ctx.accent);
  const pool = ix.words.filter((w) => w.th && !w.supp && !ctx.used.has(w.word) && w.nuclei >= 2 && w.nuclei <= 3 && w.syl.length === w.nuclei && !w.hiatus && lvOk(w, p.maxLevel || 'B1')
    && w.syl.filter((s) => s.includes('ə')).length === 1 && !w.syl[w.stress].includes('ə'));
  for (const w of shuffle(pool).slice(0, 6)) {
    const k = w.syl.findIndex((s) => s.includes('ə'));
    ctx.used.add(w.word);
    return { type: 'weak', skill: 'knowledge', key: `weak:${ctx.accent}:${w.word}`, tags: ['schwa'], word: w.word, th: w.th, say: w.word,
      prompt: 'พยางค์ไหนลดรูปเป็นเสียง /ə/ (ไม่เน้น)', ...opts(w.syl.map((s, i) => `พยางค์ที่ ${i + 1}: /${s}/`), k),
      reveal: { target: ctxWord(w) }, explain: `${w.word} ${w.ipa} — พยางค์ที่เน้นคือ /${w.syl[w.stress]}/ ส่วน /${w.syl[k]}/ ไม่เน้นจึงลดเป็น /ə/` };
  }
  return null;
};

G.count = (ctx, p) => {
  const ix = L.index(ctx.accent);
  const pool = ix.words.filter((w) => w.th && !w.supp && !ctx.used.has(w.word) && lvOk(w, 'A2') && w.units.length >= 2 && w.units.length <= 6 && w.word.length !== w.units.length
    && w.allUnits.every((u) => u.length === w.units.length));
  const w = pick(pool); if (!w) return null;
  ctx.used.add(w.word);
  const n = w.units.length;
  const set = [n, w.word.length, n + 1, n - 1, n + 2].filter((x, i, a) => x >= 1 && a.indexOf(x) === i).slice(0, 4);
  const order = shuffle(set);
  return { type: 'count', skill: 'knowledge', key: `count:${ctx.accent}:${w.word}`, tags: [], word: w.word, th: w.th, say: w.word,
    prompt: `คำนี้มีกี่เสียง (นับเสียง ไม่ใช่ตัวอักษร)`, ...opts(order.map(String), order.indexOf(n)), reveal: { target: ctxWord(w) },
    explain: `${w.word} มี ${w.word.length} ตัวอักษร แต่มี ${n} เสียง: ${w.units.map(slash).join(' ')} ${w.ipa}` };
};

/* คำพ้องรูป: เห็นคำ + ความหมาย/ชนิดคำ แล้วเลือก IPA ที่ตรงความหมายนั้น
   ตัวลวง = IPA ของอีกความหมาย + ย้ายตำแหน่งเน้น + เปลี่ยน 1 เสียงเป็นเสียงที่สับสนได้ */
function renderSyl(units, sylTexts, stress) {
  const sizes = []; let pos = 0;
  for (const t of sylTexts) { const n = unitsCount(t, units, pos); sizes.push(n); pos += n; }
  if (sylTexts.length <= 1) return slash(units.join(''));
  let out = ''; pos = 0;
  sizes.forEach((n, k) => { if (k === stress) out += 'ˈ'; out += units.slice(pos, pos + n).join(''); pos += n; });
  return slash(out);
}
G.hetero = (ctx) => {
  const list = shuffle(L.heteronyms(ctx.accent).filter((h) => !ctx.used.has(`het:${h.word}`)));
  for (const h of list) {
    const k = rand(h.senses.length); const s = h.senses[k]; const other = h.senses.filter((_, i) => i !== k);
    const right = s.ipa.replace(/ˌ/g, '');
    const cand = [];
    const push = (t) => { t = t.replace(/ˌ/g, ''); if (t !== right && !cand.includes(t)) cand.push(t); };
    other.forEach((o) => push(o.ipa));
    for (const sense of [s, ...other]) {
      if (sense.syl.length > 1) for (let j = 0; j < sense.syl.length; j += 1) if (j !== sense.stress) push(renderSyl(sense.units, sense.syl, j));
    }
    for (let i = 0; i < s.units.length && cand.length < 6; i += 1) {
      const id = L.UNIT2ID[ctx.accent].get(s.units[i]); if (!id) continue;
      for (const c of confusables(id)) { const sym = symOrNull(ctx.accent, c); if (!sym) continue; const u = s.units.slice(); u[i] = sym; push(renderSyl(u, s.syl, s.stress)); break; }
    }
    // ตัวเลือกห้ามตรงกับรูปของความหมายใดเลยนอกจากคำตอบ (กันกรณีอีกความหมายถูกด้วย)
    const ds = [cand[0], ...shuffle(cand.slice(1)).slice(0, 2)].filter(Boolean);
    if (ds.length < 3) continue;
    ctx.used.add(`het:${h.word}`);
    const order = shuffle([right, ...ds]);
    const desc = h.senses.map((x) => `${x.ctxTh} = ${x.ipa.replace(/ˌ/g, '')}${x.syl.length > 1 ? ` (เน้นพยางค์ที่ ${x.stress + 1})` : ''}`).join(' · ');
    return { type: 'hetero', skill: 'knowledge', key: `hetero:${ctx.accent}:${h.word}:${s.ctx}`, tags: ['stress'], word: h.word, th: h.th, sense: s.ctxTh,
      prompt: `${h.word} เมื่อใช้เป็น "${s.ctxTh}" ออกเสียงอย่างไร`, ...opts(order, order.indexOf(right)),
      explain: `${h.word}: ${desc}` };
  }
  return null;
};

function speakQ(ctx, p, type) {
  const id = p.sound || (p.sounds ? pick(p.sounds) : null);
  if (type === 'shadow') {
    const b = p.sentences && p.sentences.length ? pick(p.sentences) : null;
    if (!b || !ctx.caps.tts) return null;
    return { type, skill: 'speaking', key: `shadow:${ctx.accent}:${b.slice(0, 40)}`, tags: id ? [id] : [], say: b, sentence: b, prompt: 'ฟังประโยค แล้วพูดตาม (อัดเสียงเพื่อฟังเทียบ)' };
  }
  if (type === 'speak' && id && !p.word) {
    const ws = shuffle(wordsWith(ctx, id, { maxLevel: 'A2', maxUnits: 5, stressedOnly: true })).slice(0, 3);
    return { type, skill: 'speaking', key: `speak:${ctx.accent}:${id}`, tags: [id], sound: id, symbol: slash(symOrNull(ctx.accent, id)), audio: ctx.audioOk(id) ? id : null,
      words: ws.map(ctxWord), prompt: `พูดเสียง ${slash(symOrNull(ctx.accent, id))} และคำตัวอย่าง แล้วฟังเทียบกับต้นแบบ` };
  }
  const pool = id ? wordsWith(ctx, id, { maxLevel: 'A2', maxUnits: 6, stressedOnly: true }) : L.index(ctx.accent).words.filter((w) => w.th && lvOk(w, 'A2') && filterWord(w, p));
  const w = pick(pool.filter((x) => !ctx.used.has(x.word))); if (!w) return null;
  ctx.used.add(w.word);
  return { type: 'read', skill: 'speaking', key: `read:${ctx.accent}:${w.word}`, tags: id ? [id] : [], word: w.word, ipa: w.ipa, th: w.th, say: w.word,
    prompt: 'อ่านออกเสียงจาก IPA แล้วฟังเทียบกับต้นแบบ', reveal: { target: ctxWord(w) } };
}
G.speak = (ctx, p) => speakQ(ctx, p, 'speak');
G.read = (ctx, p) => speakQ(ctx, p, 'read');
G.shadow = (ctx, p) => speakQ(ctx, p, 'shadow');

/** ข้อเขียนจากคลังบทเรียน (ผู้ดูแลอนุมัติ) · item: { id, q, a, d[], x, say?, ipa?, accent? } */
G.mcq = (ctx, p) => {
  const items = (p.bank || []).filter((it) => (!it.accent || it.accent === ctx.accent) && !ctx.used.has(`mcq:${it.id}`) && !ctx.disabled.has(`mcq:${it.id}`));
  const it = pick(items); if (!it) return null;
  ctx.used.add(`mcq:${it.id}`);
  const list = [it.a, ...it.d];
  if (new Set(list).size !== list.length) return null;
  const order = shuffle(list.map((t, i) => ({ t, i })));
  return { type: 'mcq', skill: it.skill || (it.say ? 'listening' : 'knowledge'), key: `mcq:${it.id}`, tags: it.tags || [], prompt: it.q, ...(it.say ? { say: it.say, ...(it.about ? { sayAccent: it.about } : {}) } : {}), ...(it.about ? { about: it.about } : {}), ...(it.ipa ? { ipa: it.ipa } : {}),
    ...(it.sentence ? { sentence: it.sentence } : {}), ...opts(order.map((o) => o.t), order.findIndex((o) => o.i === 0)), explain: it.x };
};

const TYPES = Object.keys(G);
const TYPE_TH = {
  listen: 'Listen & Choose', sym2word: 'Symbol to Word', word2ipa: 'Word to IPA', ipa2word: 'IPA Decoder', soundmatch: 'Sound Matching', pair: 'Minimal Pairs', odd: 'Odd One Out',
  build: 'IPA Builder', hetero: 'Same Spelling, Different Sound', dictation: 'IPA Dictation', speak: 'Speak the Sound', read: 'Read Aloud', stress: 'Stress Challenge', shadow: 'Shadowing', count: 'Count the Sounds', weak: 'Weak Syllable', mcq: 'Quiz',
};

/** สร้างชุดข้อตามสูตร mix = [[type, params, count], …] · คืนข้อที่สร้างได้ (ไม่ซ้ำ key) */
function generate(ctx, mix, total) {
  const out = []; const keys = new Set();
  const plan = [];
  for (const [type, params, count] of mix) for (let i = 0; i < count; i += 1) plan.push([type, params]);
  const order = shuffle(plan);
  for (let pass = 0; pass < 3 && out.length < total; pass += 1) {
    for (const [type, params] of order) {
      if (out.length >= total) break;
      if (pass > 0 && type === 'mcq') continue;
      const q = G[type] ? G[type](ctx, params || {}) : null;
      if (!q || keys.has(q.key) || ctx.disabled.has(q.key)) continue;
      keys.add(q.key); out.push(q);
    }
  }
  return out;
}

function makeCtx(accent, caps, extra = {}) {
  return { accent, caps: { tts: true, audio: true, ...caps }, used: new Set(), usedPairs: new Set(), n: 0, disabled: extra.disabled || new Set(), audioOk: extra.audioOk || (() => false) };
}

/** ตรวจคำตอบ (ฝั่งเซิร์ฟเวอร์) */
function check(q, ans) {
  if (q.type === 'build' || q.type === 'dictation') {
    const seq = Array.isArray(ans && ans.seq) ? ans.seq.slice(0, 20).map((t) => String(t)) : [];
    const map = new Map(q.tiles.map((t) => [t.id, t.text]));
    const text = seq.map((id) => map.get(id)).filter(Boolean).join(' ');
    return { correct: q.answerSeq.includes(text), given: text };
  }
  if (q.skill === 'speaking') return { correct: null };
  const key = ans && ans.key;
  if (!KEYS.includes(key)) return { invalid: true };
  return { correct: key === q.answer, given: key };
}

/** ข้อที่ส่งให้หน้าเว็บ (ตัดเฉลย/คำอธิบายออก) */
function publicQ(q, i) {
  const { answer, answerSeq, explain, reveal, ...rest } = q; void answer; void answerSeq; void explain; void reveal;
  return { i, ...rest };
}

module.exports = { G, TYPES, TYPE_TH, generate, makeCtx, check, publicQ, confusables, filterWord, nearWords };
