/*
  v1.29.0 ตารางอักษรไขว้ (ใช้ร่วม: Daily Crossword + Crossword เล่นกับเพื่อน)
  - พิมพ์ลงช่องโดยตรง: แป้นพิมพ์จริง A–Z (ใช้ e.code → พิมพ์ได้แม้แป้นเป็นภาษาไทย · รับตัวเล็ก/ใหญ่) · ลูกศร · Backspace · Delete · Tab (คำถัดไป) · Space (สลับแนว) · Enter (ตรวจ)
  - มือถือ/แท็บเล็ต: แป้นพิมพ์บนจอ (ไม่เปิดคีย์บอร์ดของระบบ → ไม่บังตาราง)
  - แตะช่องเดิมซ้ำตรงจุดตัด = สลับแนวนอน/แนวตั้ง · ช่องที่ล็อก (ตรวจถูก/เปิดด้วยตัวช่วย/เพื่อนไขแล้ว) แก้ไม่ได้และข้ามเวลาพิมพ์
  - ช่องที่เลือก (is-cur) กับคำที่กำลังกรอก (is-word) แยกสีชัดเจน
  mount(el, { rows, cols, cells, words, letters, locked, cellClass(k), onChange(k, ch), onSelect(word), onEnter(), label })
    → { select(idx), setState({ letters, locked }), current(), letters(), wordLetters(idx), refresh(), destroy(), focusCell() }
*/
(function () {
  'use strict';
  const esc = (x) => String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const kOf = (r, c) => `${r},${c}`;
  const cellsOfWord = (w) => Array.from({ length: w.len }, (_, k) => kOf(w.row + (w.dir === 'down' ? k : 0), w.col + (w.dir === 'across' ? k : 0)));
  const touchy = () => (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 1024;

  let active = null;   // ตารางที่รับแป้นพิมพ์อยู่ (มีได้ทีละตาราง)
  document.addEventListener('keydown', (e) => { if (active) active.onKey(e); });

  function mount(el, opts) {
    const o = { cellClass: () => '', onChange: () => {}, onSelect: () => {}, onEnter: () => {}, label: 'ตารางอักษรไขว้', ...opts };
    const st = {
      letters: { ...(o.letters || {}) }, locked: new Set(o.locked || []),
      cur: null, dir: 'across', word: null,
    };
    const byCell = new Map();
    o.words.forEach((w) => cellsOfWord(w).forEach((k, i) => { if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push({ w, i }); }));
    const nums = new Map(); o.words.forEach((w) => nums.set(kOf(w.row, w.col), w.num));

    el.classList.add('cwg');
    el.innerHTML = `<div class="cwg-board" role="grid" aria-label="${esc(o.label)}" style="--cols:${o.cols};--rows:${o.rows}">${board()}</div>`;
    const boardEl = el.querySelector('.cwg-board');

    function board() {
      let h = '';
      for (let r = 0; r < o.rows; r += 1) {
        for (let c = 0; c < o.cols; c += 1) {
          const k = kOf(r, c);
          if (!byCell.has(k)) { h += '<span class="cwg-x" aria-hidden="true"></span>'; continue; }
          h += `<button type="button" class="cwg-cell" data-k="${k}" tabindex="-1">${nums.has(k) ? `<small>${nums.get(k)}</small>` : ''}<span></span></button>`;
        }
      }
      return h;
    }
    function paint() {
      const wk = new Set(st.word ? cellsOfWord(st.word) : []);
      boardEl.querySelectorAll('.cwg-cell').forEach((b) => {
        const k = b.dataset.k; const ch = st.letters[k] || '';
        b.querySelector('span').textContent = ch.toUpperCase();
        b.className = `cwg-cell${wk.has(k) ? ' is-word' : ''}${k === st.cur ? ' is-cur' : ''}${st.locked.has(k) ? ' is-locked' : ''}${ch ? ' has-ch' : ''} ${o.cellClass(k) || ''}`.trim();
        const r = Number(k.split(',')[0]) + 1; const c = Number(k.split(',')[1]) + 1;
        b.setAttribute('aria-label', `แถว ${r} คอลัมน์ ${c}${ch ? ` ตัว ${ch.toUpperCase()}` : ' ว่าง'}${st.locked.has(k) ? ' (ล็อก)' : ''}`);
        if (k === st.cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    }
    function wordAt(k, dir) { const l = byCell.get(k) || []; return (l.find((x) => x.w.dir === dir) || l[0] || {}).w || null; }
    function setCur(k, dir, { scroll = true } = {}) {
      if (!byCell.has(k)) return;
      const l = byCell.get(k);
      const d = l.some((x) => x.w.dir === dir) ? dir : l[0].w.dir;
      st.cur = k; st.dir = d; const w = wordAt(k, d);
      const changed = !st.word || st.word.idx !== w.idx;
      st.word = w;
      paint();
      if (changed) o.onSelect(w);
      if (scroll) { const b = boardEl.querySelector(`[data-k="${k}"]`); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
    function select(idx, { cell = null, scroll = true } = {}) {
      const w = o.words.find((x) => x.idx === idx); if (!w) return;
      const ks = cellsOfWord(w);
      const k = cell && ks.includes(cell) ? cell : (ks.find((x) => !st.letters[x] && !st.locked.has(x)) || ks.find((x) => !st.locked.has(x)) || ks[0]);
      st.dir = w.dir; st.cur = k; st.word = w; paint(); o.onSelect(w);
      if (scroll) { const b = boardEl.querySelector(`[data-k="${k}"]`); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
    function step(delta, { skipLocked = true } = {}) {
      if (!st.word) return;
      const ks = cellsOfWord(st.word); let i = ks.indexOf(st.cur);
      for (;;) {
        i += delta; if (i < 0 || i >= ks.length) return;
        if (!skipLocked || !st.locked.has(ks[i])) { st.cur = ks[i]; paint(); return; }
      }
    }
    function put(ch) {
      if (!st.cur) return;
      if (!st.locked.has(st.cur)) { st.letters[st.cur] = ch; o.onChange(st.cur, ch); }
      // ไปช่องถัดไปที่ยังแก้ได้ในคำเดียวกัน
      const ks = cellsOfWord(st.word); let i = ks.indexOf(st.cur);
      while (i + 1 < ks.length) { i += 1; if (!st.locked.has(ks[i])) { st.cur = ks[i]; break; } }
      paint();
    }
    function back() {
      if (!st.cur) return;
      if (st.letters[st.cur] && !st.locked.has(st.cur)) { delete st.letters[st.cur]; o.onChange(st.cur, ''); paint(); return; }
      const ks = cellsOfWord(st.word); let i = ks.indexOf(st.cur);
      while (i > 0) { i -= 1; if (!st.locked.has(ks[i])) { st.cur = ks[i]; if (st.letters[st.cur]) { delete st.letters[st.cur]; o.onChange(st.cur, ''); } break; } }
      paint();
    }
    function del() { if (st.cur && st.letters[st.cur] && !st.locked.has(st.cur)) { delete st.letters[st.cur]; o.onChange(st.cur, ''); paint(); } }
    function arrow(dr, dc) {
      if (!st.cur) return;
      const want = dr ? 'down' : 'across';
      // ลูกศรตั้งฉากกับแนวปัจจุบัน และช่องนี้มีคำแนวนั้น → สลับแนวก่อน
      if (want !== st.dir && (byCell.get(st.cur) || []).some((x) => x.w.dir === want)) { setCur(st.cur, want); return; }
      let [r, c] = st.cur.split(',').map(Number);
      for (let n = 0; n < Math.max(o.rows, o.cols); n += 1) {
        r += dr; c += dc; if (r < 0 || c < 0 || r >= o.rows || c >= o.cols) return;
        if (byCell.has(kOf(r, c))) { setCur(kOf(r, c), want); return; }
      }
    }
    function nextWord(delta) {
      if (!o.words.length) return;
      const list = o.words; const i = st.word ? list.findIndex((w) => w.idx === st.word.idx) : -1;
      const n = list[(i + delta + list.length) % list.length]; select(n.idx);
    }
    function toggleDir() { if (st.cur) setCur(st.cur, st.dir === 'across' ? 'down' : 'across', { scroll: false }); }

    const api = {
      onKey(e) {
        if (!el.isConnected || el.closest('.hidden')) { if (active === api) active = null; return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (document.querySelector('.modal-overlay')) return;
        const m = /^Key([A-Z])$/.exec(e.code || '');
        const letter = m ? m[1].toLowerCase() : (/^[a-z]$/i.test(e.key || '') ? e.key.toLowerCase() : null);
        if (letter) { e.preventDefault(); put(letter); return; }
        switch (e.key) {
          case 'Backspace': e.preventDefault(); back(); break;
          case 'Delete': e.preventDefault(); del(); break;
          case 'ArrowLeft': e.preventDefault(); arrow(0, -1); break;
          case 'ArrowRight': e.preventDefault(); arrow(0, 1); break;
          case 'ArrowUp': e.preventDefault(); arrow(-1, 0); break;
          case 'ArrowDown': e.preventDefault(); arrow(1, 0); break;
          case 'Tab': e.preventDefault(); nextWord(e.shiftKey ? -1 : 1); break;
          case ' ': if (t && t.tagName === 'BUTTON' && !t.classList.contains('cwg-cell')) return; e.preventDefault(); toggleDir(); break;
          case 'Enter': if (t && t.tagName === 'BUTTON' && !t.classList.contains('cwg-cell')) return; e.preventDefault(); o.onEnter(); break;
          default:
        }
      },
      select, refresh: paint,
      current: () => st.word, cur: () => st.cur, dir: () => st.dir,
      letters: () => ({ ...st.letters }),
      wordLetters: (idx) => { const w = o.words.find((x) => x.idx === idx); return w ? cellsOfWord(w).map((k) => st.letters[k] || '') : []; },
      wordCells: (idx) => { const w = o.words.find((x) => x.idx === idx); return w ? cellsOfWord(w) : []; },
      setState({ letters, locked }) { if (letters) st.letters = { ...letters }; if (locked) st.locked = new Set(locked); paint(); },
      setLetter(k, ch) { if (ch) st.letters[k] = ch; else delete st.letters[k]; paint(); },
      key: (ch) => { if (ch === 'back') back(); else put(ch); },
      activate: () => { active = api; },
      destroy: () => { if (active === api) active = null; },
    };
    boardEl.addEventListener('click', (e) => {
      const b = e.target.closest('.cwg-cell'); if (!b) return;
      const k = b.dataset.k;
      active = api;
      if (k === st.cur && (byCell.get(k) || []).length > 1) toggleDir();   // แตะช่องเดิมตรงจุดตัด = สลับแนว
      else setCur(k, st.dir, { scroll: false });
    });
    active = api;
    paint();
    return api;
  }

  /** แป้นพิมพ์บนจอ (มือถือ/แท็บเล็ต) — กดแล้วส่งเข้าตารางที่ระบุ · extra = ปุ่มเพิ่ม (เช่น ตรวจคำ) */
  function keyboard(el, grid, { extra = '' } = {}) {
    el.innerHTML = `<div class="cwg-kb" role="group" aria-label="แป้นพิมพ์">${KEYS.map((row, i) => `<div class="cwg-kb-row">${
      row.split('').map((ch) => `<button type="button" class="cwg-key" data-key="${ch}" aria-label="${ch.toUpperCase()}">${ch.toUpperCase()}</button>`).join('')
    }${i === 2 ? `<button type="button" class="cwg-key cwg-key-back" data-key="back" aria-label="ลบ">${window.EQG && window.EQG.icon ? window.EQG.icon('delete', 'icon icon-sm') : 'DEL'}</button>` : ''}</div>`).join('')}${extra}</div>`;
    el.querySelectorAll('[data-key]').forEach((b) => {
      // pointerdown: ตอบสนองทันที ไม่ดีเลย์ 300ms และไม่ขโมยโฟกัส
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); grid.activate(); grid.key(b.dataset.key); });
      b.addEventListener('click', (e) => { if (e.detail === 0) { grid.activate(); grid.key(b.dataset.key); } });   // กด Enter/Space บนปุ่ม (แป้นจริง/โปรแกรมอ่านจอ)
    });
  }

  window.EQCWGrid = { mount, keyboard, touchy, cellsOfWord };
}());
