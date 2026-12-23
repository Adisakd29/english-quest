/* =====================================================================
   v1.30.0 Picture Quest — แตะภาพ พิมพ์ศัพท์ (window.EQPicQuest) · #/picquest · #/picquest/<ด่าน>
   - ภาพฉาก + พื้นที่แตะอยู่ใน SVG เดียวกัน (viewBox เดียว) แล้วย่อ/ขยาย/เลื่อนด้วย transform ชุดเดียว → ตำแหน่งตรงกันทุกขนาดจอ
   - เลือกวัตถุ: แตะ/คลิก หรือ Tab + Enter · ไฮไลต์เฉพาะชิ้นที่เลือก (เส้นขอบหนา + หมายเลข) · ตอบถูก = เครื่องหมายถูก + หมายเลข (ไม่พึ่งสีอย่างเดียว)
   - ช่องตอบ: ล่างจอบนมือถือ (ลอยเหนือคีย์บอร์ดด้วย visualViewport) · ใบ้ตัวอักษรแรก · ข้ามไปชิ้นอื่น · "หาชิ้นที่เหลือ" ไฮไลต์ทีละชิ้น
   - คำตอบ/คำแปลมาจากเซิร์ฟเวอร์เฉพาะชิ้นที่ตอบถูกแล้ว · ข้อความทุกจุดผ่าน esc() · ภาพ SVG มาจากเซิร์ฟเวอร์ (สร้างจากข้อมูลด่าน ไม่มีข้อมูลผู้ใช้)
   ===================================================================== */
(function () {
  const App = () => window.EQApp;
  const api = (p, o) => App().api(`/picture-quest${p}`, o);
  const ICON = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = () => document.getElementById('screen-picquest-root');
  const SCENE_IC = { classroom: 'book-open', kitchen: 'utensils', workbench: 'cpu', bedroom: 'moon', bathroom: 'sparkles', 'living-room': 'house', office: 'briefcase', garden: 'sprout' };
  let S = null;   // { d (ข้อมูลด่าน), sel, z: {s, x, y}, cycle }
  let busy = false;

  const setHash = (p) => { const t = `#/picquest${p ? `/${encodeURIComponent(p)}` : ''}`; if (location.hash !== t) history.replaceState(null, '', t); };
  const focusTitle = (id) => requestAnimationFrame(() => { const h = document.getElementById(id); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } window.scrollTo(0, 0); });
  const loading = (el) => { el.innerHTML = '<div class="gl-loading" role="status"><span class="gl-spin" aria-hidden="true"></span>กำลังโหลด…</div>'; };
  function errorBox(el, err, retry) {
    el.innerHTML = `<div class="gl-empty" role="alert">${ICON('wifi-off', 'icon icon-lg')}<p>${esc((err && err.message) || 'โหลดไม่สำเร็จ')}</p><button class="btn btn-secondary" type="button" data-retry>ลองใหม่</button></div>`;
    el.querySelector('[data-retry]').addEventListener('click', retry);
  }

  /* ---------------- หน้ารวมด่าน ---------------- */
  async function openHub() {
    S = null; teardownBar();
    App().showScreen('screen-picquest'); setHash(null);
    const el = root(); loading(el);
    let d;
    try { d = await api(''); } catch (err) { errorBox(el, err, openHub); return; }
    el.innerHTML = `
      <button class="game-exit gl-back" type="button" data-pq-nav="play">${ICON('arrow-left', 'icon icon-sm')} เล่น</button>
      <header class="pq-hero"><p class="gl-kicker">${ICON('image', 'icon icon-sm')} PICTURE QUEST</p>
        <h1 class="page-title" id="pq-title">แตะภาพ พิมพ์ศัพท์</h1>
        <p class="gl-note">แตะสิ่งของในภาพ แล้วพิมพ์ชื่อภาษาอังกฤษ · ตอบลำดับไหนก็ได้ · ครบทุกชิ้น = จบด่าน</p></header>
      <ul class="pq-scenes">${d.scenes.map((s) => `<li><button type="button" class="pq-scene${s.completed ? ' is-done' : ''}" data-pq-open="${esc(s.id)}">
        <span class="pq-scene-ic">${ICON(SCENE_IC[s.id] || 'image', 'icon')}</span>
        <span class="pq-scene-body"><b>${esc(s.title)} <small>${esc(s.titleTh)}</small></b>
          <span class="pq-bar" aria-hidden="true"><i style="width:${Math.round((s.found / Math.max(1, s.total)) * 100)}%"></i></span>
          <small>${s.completed ? `${ICON('circle-check', 'icon icon-xs')} ผ่านแล้ว · ` : ''}${s.found}/${s.total} ชิ้น · ${esc(s.cefr)} · ${s.completed ? `ได้ ${s.expEarned} EXP แล้ว` : `ถูกชิ้นละ +3 EXP · รวมสูงสุด ${s.exp} EXP`}</small></span>
        <span class="pq-scene-go">${s.found && !s.completed ? 'เล่นต่อ' : s.completed ? 'ดู/เล่นซ้ำ' : 'เริ่ม'} ${ICON('chevron-right', 'icon icon-sm')}</span></button></li>`).join('')}</ul>
      <p class="tq-disclaimer">${ICON('info', 'icon icon-sm')} ภาพวาดเวกเตอร์ที่ทำขึ้นใหม่สำหรับ EnglishQuest · ไม่มีชื่อเฉลยในภาพ · ความคืบหน้าบันทึกในบัญชี กลับมาเล่นต่อได้ · EXP ได้ครั้งแรกที่ผ่านแต่ละด่านเท่านั้น</p>`;
    focusTitle('pq-title');
  }

  /* ---------------- หน้าเล่น ---------------- */
  async function openScene(id) {
    teardownBar();
    App().showScreen('screen-picquest'); setHash(id);
    const el = root(); loading(el);
    let d;
    try { d = await api(`/${encodeURIComponent(id)}`); } catch (err) { errorBox(el, err, () => openScene(id)); return; }
    S = { d, sel: null, z: { s: 1, x: 0, y: 0 }, cycle: -1 };
    if (d.runDone) { renderSummary(); return; }
    renderPlay();
  }
  const pts = (area) => area.map(([x, y]) => `${(x * S.d.view[0]).toFixed(1)},${(y * S.d.view[1]).toFixed(1)}`).join(' ');
  function centroid(o) { const n = o.area.length; return [o.area.reduce((s, q) => s + q[0], 0) / n * S.d.view[0], o.area.reduce((s, q) => s + q[1], 0) / n * S.d.view[1]]; }
  function hitsSvg() {
    const d = S.d;
    return d.objects.map((o) => {
      const [cx, cy] = centroid(o);
      const label = o.found ? `วัตถุที่ ${o.n}: ` + o.word + ' (ตอบแล้ว)' : `วัตถุที่ ${o.n} (ยังไม่ได้ตอบ)`;   // esc ทั้งข้อความตอนใส่ aria-label
      return `<g class="pq-obj${o.found ? ' is-found' : ''}${S.sel === o.id ? ' is-sel' : ''}" data-oid="${esc(o.id)}">
        <polygon class="pq-hit" points="${pts(o.area)}" tabindex="0" role="button" aria-label="${esc(label)}" data-oid="${esc(o.id)}"/>
        ${o.found ? markSvg(o, cx, cy) : ''}
        ${S.sel === o.id ? `<g class="pq-badge" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" aria-hidden="true"><circle r="22"/><text y="8" text-anchor="middle">${o.n}</text></g>` : ''}
      </g>`;
    }).join('');
  }
  /** v1.30.0 ชิ้นที่ทายถูก: เครื่องหมายถูก + ป้ายคำศัพท์บนภาพตรงวัตถุนั้น (ขนาดคงที่บนจอ ไม่ว่าจอกว้างแค่ไหน) */
  function markSvg(o, cx, cy) {
    const k = labelScale(); const fs = 30 * k; const w = Math.max(3, String(o.word).length) * fs * 0.6 + fs * 1.1; const h = fs * 1.6;
    const ly = Math.min(S.d.view[1] - h / 2 - 4, cy + 30 * k + h / 2);
    const lx = Math.max(w / 2 + 4, Math.min(S.d.view[0] - w / 2 - 4, cx));
    return `<g class="pq-mark${S.pop === o.id ? ' is-pop' : ''}" aria-hidden="true">
      <g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${k.toFixed(2)})"><circle r="24"/><path d="M-11 0 l7 8 l14 -16" /></g>
      <g class="pq-label" transform="translate(${lx.toFixed(1)} ${ly.toFixed(1)})"><rect x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(h / 2).toFixed(1)}"/><text y="${(fs * 0.36).toFixed(1)}" text-anchor="middle" lang="en" style="font-size:${fs.toFixed(1)}px">${esc(o.word)}</text></g>
    </g>`;
  }
  /** ขยายเครื่องหมาย/ป้ายเมื่อภาพแสดงเล็ก (มือถือ) ให้อ่านออก ~12px · ซูมแล้วเล็กลงตาม (ไม่บังภาพ) */
  function labelScale() {
    const st = document.getElementById('pq-stage'); const wpx = st ? st.clientWidth : 800;
    const z = (S.z && S.z.s) || 1;
    return Math.max(0.8, Math.min(3, (12 / 30) * (S.d.view[0] / Math.max(200, wpx)) / z));
  }
  /* v1.30.0 แป้นพิมพ์บนจอ (แบบเดียวกับ Raid Spelling Strike) — มือถือ/แท็บเล็ตไม่เปิดคีย์บอร์ดของเครื่อง · คอมพิวเตอร์พิมพ์ด้วยคีย์บอร์ดจริงได้ด้วย */
  const KB_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const coarse = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  function setKeys(on) { root().querySelectorAll('[data-pq-key]').forEach((b) => { b.disabled = !on; }); }
  function typeKey(k) {
    const inp = document.getElementById('pq-input'); if (!inp || inp.disabled || busy) return;
    if (k === 'go') { submit(); return; }
    let v = inp.value;
    if (k === 'back') v = v.slice(0, -1);
    else if (k === 'clear') v = '';
    else if (k === 'space') { if (v && !v.endsWith(' ')) v += ' '; }
    else if (v.length < 40) v += k;
    inp.value = v;
    if (navigator.vibrate && coarse()) { try { navigator.vibrate(8); } catch (_) { /* - */ } }
  }
  function renderPlay() {
    const d = S.d; const found = d.objects.filter((o) => o.found).length;
    root().innerHTML = `
      <div class="pq-top">
        <button class="game-exit" type="button" data-pq-hub aria-label="กลับหน้ารวมด่าน">${ICON('arrow-left', 'icon icon-sm')}</button>
        <div class="pq-top-t"><h1 class="pq-h" id="pq-ptitle">${esc(d.title)} <small>${esc(d.titleTh)}</small></h1>
          <div class="pq-prog"><span class="pq-bar" role="progressbar" aria-label="ความคืบหน้า" aria-valuemin="0" aria-valuemax="${d.total}" aria-valuenow="${found}"><i style="width:${Math.round((found / d.total) * 100)}%"></i></span><b id="pq-count">${found}/${d.total}</b></div></div>
      </div>
      <div class="pq-tools" role="toolbar" aria-label="เครื่องมือภาพ">
        <button type="button" class="btn btn-secondary btn-sm" data-pq-zoom="-1" aria-label="ย่อภาพ">${ICON('minus', 'icon icon-sm')}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-pq-zoom="1" aria-label="ขยายภาพ">${ICON('plus', 'icon icon-sm')}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-pq-fit aria-label="พอดีจอ">${ICON('maximize', 'icon icon-sm')}</button>
        <button type="button" class="btn btn-primary btn-sm" data-pq-find>${ICON('search', 'icon icon-sm')} หาชิ้นที่เหลือ</button>
      </div>
      <div class="pq-stage" id="pq-stage" aria-label="ภาพฉาก ${esc(d.titleTh)} — แตะสิ่งของเพื่อเลือก (ใช้ Tab เลือกด้วยคีย์บอร์ด)">
        <div class="pq-world" id="pq-world">
          <svg class="pq-svg" viewBox="0 0 ${d.view[0]} ${d.view[1]}" preserveAspectRatio="xMidYMid meet">
            <g class="pq-art">${d.image}</g><g class="pq-hits" id="pq-hits">${hitsSvg()}</g>
          </svg>
        </div>
      </div>
      <p class="pq-help">${ICON('info', 'icon icon-xs')} แตะสิ่งของในภาพ · ลากเพื่อเลื่อน · หนีบนิ้ว/ปุ่ม +/− เพื่อซูม · ตอบลำดับไหนก็ได้</p>
      <form class="pq-bar-ans" id="pq-ans" autocomplete="off" role="search" novalidate>
        <div class="pq-ans-top"><b id="pq-sel-label">แตะสิ่งของในภาพเพื่อเริ่ม</b><span id="pq-hint" class="pq-hint" aria-live="polite"></span></div>
        <div class="pq-ans-row">
          <label class="sr-only" for="pq-input">คำภาษาอังกฤษของวัตถุที่เลือก</label>
          <input id="pq-input" class="gl-input pq-input" type="search" name="pq-word" lang="en" inputmode="text" enterkeyhint="send" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" maxlength="40" placeholder="พิมพ์คำภาษาอังกฤษ" disabled>
          <button type="submit" class="btn btn-primary pq-send" id="pq-send" disabled aria-label="ตรวจคำตอบ">${ICON('check', 'icon icon-sm')}</button>
        </div>
        <div class="pq-kb" role="group" aria-label="แป้นพิมพ์บนจอ">${KB_ROWS.map((row, ri) => `<div class="pq-kb-row">${[...row].map((k) => `<button type="button" class="pq-key" data-pq-key="${k}" disabled>${k.toUpperCase()}</button>`).join('')}${ri === 2 ? `<button type="button" class="pq-key pq-key-wide" data-pq-key="back" aria-label="ลบตัวอักษร" disabled>${ICON('delete', 'icon icon-sm')}</button>` : ''}</div>`).join('')}
          <div class="pq-kb-row"><button type="button" class="pq-key pq-key-wide pq-key-clear" data-pq-key="clear" aria-label="ล้างคำที่พิมพ์" disabled>ล้าง</button><button type="button" class="pq-key pq-key-space" data-pq-key="space" aria-label="เว้นวรรค" disabled>space</button><button type="button" class="pq-key pq-key-go" data-pq-key="go" disabled>${ICON('check', 'icon icon-sm')} ตรวจคำตอบ</button></div></div>
        <div class="pq-ans-row pq-ans-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-pq-hint disabled>${ICON('lightbulb', 'icon icon-sm')} ใบ้ตัวแรก</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pq-next disabled>${ICON('chevron-right', 'icon icon-sm')} ข้าม/ชิ้นอื่น</button>
        </div>
        <p class="pq-fb" id="pq-fb" aria-live="polite"></p>
      </form>`;
    applyZoom(); bindStage(); bindBar();
    if (coarse()) { const i = document.getElementById('pq-input'); i.readOnly = true; i.setAttribute('inputmode', 'none'); }   // ไม่เปิดคีย์บอร์ดของเครื่อง
    focusTitle('pq-ptitle');
  }
  function refreshHits() {
    const g = document.getElementById('pq-hits'); if (g) g.innerHTML = hitsSvg();
    const d = S.d; const found = d.objects.filter((o) => o.found).length;
    const c = document.getElementById('pq-count'); if (c) c.textContent = `${found}/${d.total}`;
    const bar = root().querySelector('.pq-top .pq-bar'); if (bar) { bar.setAttribute('aria-valuenow', found); bar.firstElementChild.style.width = `${Math.round((found / d.total) * 100)}%`; }
  }
  function select(id, { focusInput = true, center = false } = {}) {
    const o = S.d.objects.find((x) => x.id === id);
    if (!o) return;
    if (o.found) { fb(`${ICON('circle-check', 'icon icon-xs')} วัตถุที่ ${o.n} ตอบแล้ว: <b lang="en">${esc(o.word)}</b> = ${esc(o.th)}`, 'ok'); return; }
    S.sel = id; refreshHits();
    const inp = document.getElementById('pq-input');
    document.getElementById('pq-sel-label').textContent = `วัตถุที่ ${o.n} — ชื่อภาษาอังกฤษคืออะไร?`;
    document.getElementById('pq-hint').innerHTML = o.hint ? hintHtml(o.hint) : '';
    inp.disabled = false; document.getElementById('pq-send').disabled = false;
    root().querySelectorAll('[data-pq-hint],[data-pq-next]').forEach((b) => { b.disabled = false; });
    setKeys(true);
    inp.value = ''; fb('');
    if (center) centerOn(o);
    if (focusInput && !coarse()) inp.focus({ preventScroll: true });
  }
  const hintHtml = (h) => `ใบ้: <b lang="en" class="pq-pattern">${esc(h.pattern)}</b> (${h.letters} ตัวอักษร)`;
  function fb(html, kind = '') { const el = document.getElementById('pq-fb'); if (el) { el.className = `pq-fb${kind ? ` is-${kind}` : ''}`; el.innerHTML = html; } }
  function remaining() { return S.d.objects.filter((o) => !o.found); }
  function nextOne() {
    const rem = remaining(); if (!rem.length) return null;
    const order = S.d.objects.map((o) => o.id);
    const from = S.sel ? order.indexOf(S.sel) : S.cycle;
    for (let k = 1; k <= order.length; k += 1) { const id = order[(from + k + order.length) % order.length]; if (rem.some((o) => o.id === id)) { S.cycle = order.indexOf(id); return id; } }
    return rem[0].id;
  }

  async function submit() {
    if (busy || !S || !S.sel) return;
    const inp = document.getElementById('pq-input'); const text = inp.value.trim();
    if (!text) { fb('พิมพ์คำภาษาอังกฤษก่อน', 'warn'); if (!coarse()) inp.focus(); return; }
    busy = true;
    let r;
    try { r = await api(`/${encodeURIComponent(S.d.id)}/answer`, { method: 'POST', body: { obj: S.sel, text } }); }
    catch (err) { fb(esc((err && err.message) || 'ส่งคำตอบไม่สำเร็จ'), 'bad'); busy = false; return; }
    busy = false;
    const o = S.d.objects.find((x) => x.id === S.sel);
    if (!r.correct) {
      fb(r.near ? `${ICON('pencil', 'icon icon-xs')} ใกล้แล้ว! ลองตรวจตัวสะกดอีกครั้ง (ยังไม่นับ)` : `${ICON('x', 'icon icon-xs')} ยังไม่ถูก ลองใหม่ หรือกด "ใบ้ตัวแรก"`, r.near ? 'warn' : 'bad');
      if (!coarse()) inp.select(); return;
    }
    Object.assign(o, { found: true, word: r.word, th: r.th, example: r.example, exampleTh: r.exampleTh });
    S.sel = null; S.pop = o.id; refreshHits(); S.pop = null;
    const piece = r.exp ? (r.exp.piece !== undefined ? r.exp.piece : r.exp.gained) : 0;
    fb(`${ICON('circle-check', 'icon icon-xs')} ถูกต้อง! <b lang="en">${esc(r.word)}</b> = ${esc(r.th)}${piece ? ` <span class="pq-exp">+${piece} EXP</span>` : ''}`, 'ok');
    document.getElementById('pq-sel-label').textContent = r.done ? 'ครบทุกชิ้นแล้ว!' : 'แตะสิ่งของชิ้นต่อไป หรือกด "หาชิ้นที่เหลือ"';
    document.getElementById('pq-hint').innerHTML = ''; inp.value = ''; inp.disabled = true; document.getElementById('pq-send').disabled = true;
    root().querySelectorAll('[data-pq-hint],[data-pq-next]').forEach((b) => { b.disabled = true; });
    setKeys(false);
    if (r.exp && r.exp.levelInfo && App().applyLevelInfo) App().applyLevelInfo(r.exp.levelInfo, r.exp.leveledUp);
    if (r.done) { S.d.runDone = true; S.d.completed = true; S.result = r; setTimeout(renderSummary, 700); }
  }
  async function askHint() {
    if (busy || !S || !S.sel) return;
    busy = true;
    try {
      const r = await api(`/${encodeURIComponent(S.d.id)}/hint`, { method: 'POST', body: { obj: S.sel } });
      const o = S.d.objects.find((x) => x.id === r.id); if (o) o.hint = r.hint;
      document.getElementById('pq-hint').innerHTML = hintHtml(r.hint);
      if (!coarse()) document.getElementById('pq-input').focus({ preventScroll: true });
    } catch (err) { fb(esc((err && err.message) || 'ขอคำใบ้ไม่สำเร็จ'), 'bad'); } finally { busy = false; }
  }

  function renderSummary() {
    teardownBar();
    const d = S.d; const r = S.result;
    const list = (r && r.summary) || d.objects;
    root().innerHTML = `
      <button class="game-exit gl-back" type="button" data-pq-hub>${ICON('arrow-left', 'icon icon-sm')} ด่านทั้งหมด</button>
      <header class="pq-hero"><p class="gl-kicker">${ICON('trophy', 'icon icon-sm')} จบด่าน ${esc(d.title)}</p>
        <h1 class="page-title" id="pq-stitle">ครบทั้ง ${d.total} ชิ้น!</h1>
        <p class="gl-note">${r && r.exp && r.exp.bonus ? `ผ่านด่านครั้งแรก · โบนัสจบด่าน +${r.exp.bonus} EXP (ได้ชิ้นละ +3 EXP ระหว่างเล่นแล้ว)` : 'ด่านนี้รับ EXP ไปแล้ว — เล่นซ้ำเพื่อทบทวนได้'}</p></header>
      <ul class="pq-sum">${list.map((o, i) => `<li><span class="pq-sum-n">${i + 1}</span><div><b lang="en">${esc(o.word)}</b> <span>${esc(o.th)}</span>${o.hinted ? ` <span class="pq-tag">${ICON('lightbulb', 'icon icon-xs')} ใช้คำใบ้</span>` : ''}
        <p lang="en">${esc(o.example)}</p><small>${esc(o.exampleTh)}</small></div></li>`).join('')}</ul>
      <div class="gl-actions"><button class="btn btn-primary" type="button" data-pq-replay>${ICON('refresh-cw', 'icon icon-sm')} เล่นด่านนี้อีกครั้ง</button>
        <button class="btn btn-secondary" type="button" data-pq-hub>เลือกด่านอื่น</button></div>`;
    focusTitle('pq-stitle');
  }

  /* ---------------- ซูม / เลื่อน (transform ชุดเดียวกับพื้นที่แตะ) ---------------- */
  function stageBox() { const st = document.getElementById('pq-stage'); return st ? st.getBoundingClientRect() : { width: 1, height: 1, left: 0, top: 0 }; }
  function clampZ() {
    const z = S.z; const b = stageBox();
    z.s = Math.max(1, Math.min(4, z.s));
    const w = b.width * z.s; const h = (b.width * (S.d.view[1] / S.d.view[0])) * z.s; const sh = b.height;
    z.x = Math.min(0, Math.max(b.width - w, z.x));
    z.y = h <= sh ? (sh - h) / 2 : Math.min(0, Math.max(sh - h, z.y));
  }
  function applyZoom() { const w = document.getElementById('pq-world'); if (!w || !S) return; clampZ(); w.style.transform = `translate(${S.z.x}px, ${S.z.y}px) scale(${S.z.s})`;
    if (S.labelZ !== S.z.s && S.d.objects.some((o) => o.found)) { clearTimeout(S.labelT); S.labelT = setTimeout(() => { if (S && S.labelZ !== S.z.s) { S.labelZ = S.z.s; refreshHits(); } }, 220); } }
  function zoomAt(f, px, py) {
    const b = stageBox(); const z = S.z;
    const cx = px == null ? b.width / 2 : px - b.left; const cy = py == null ? b.height / 2 : py - b.top;
    const ns = Math.max(1, Math.min(4, z.s * f)); const k = ns / z.s;
    z.x = cx - (cx - z.x) * k; z.y = cy - (cy - z.y) * k; z.s = ns; applyZoom();
  }
  function centerOn(o) {
    const b = stageBox(); const [cx, cy] = centroid(o); const unit = b.width / S.d.view[0];
    if (S.z.s < 2 && b.width < 700) S.z.s = 2;
    S.z.x = b.width / 2 - cx * unit * S.z.s; S.z.y = b.height / 2 - cy * unit * S.z.s; applyZoom();
  }
  function bindStage() {
    const st = document.getElementById('pq-stage'); if (!st) return;
    const P = new Map(); let drag = null; let pinch = null;
    st.addEventListener('pointerdown', (e) => {
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (P.size === 1) drag = { x: e.clientX, y: e.clientY, zx: S.z.x, zy: S.z.y, moved: false, target: e.target };
      if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: S.z.s }; drag = null; }
    });
    st.addEventListener('pointermove', (e) => {
      if (!P.has(e.pointerId)) return;
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && P.size === 2) {
        const [a, b] = [...P.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        const f = (pinch.s * (d / pinch.d)) / S.z.s; zoomAt(f, (a.x + b.x) / 2, (a.y + b.y) / 2); e.preventDefault(); return;
      }
      if (drag) {
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 8) { drag.moved = true; try { st.setPointerCapture(e.pointerId); } catch (_) { /* ok */ } }
        if (drag.moved) { S.z.x = drag.zx + dx; S.z.y = drag.zy + dy; applyZoom(); }
      }
    });
    const end = (e) => {
      const wasTap = drag && !drag.moved && P.size === 1;
      const t = drag && drag.target;
      P.delete(e.pointerId); if (P.size < 2) pinch = null;
      if (wasTap && e.type === 'pointerup') { const hit = t && t.closest && t.closest('[data-oid]'); if (hit) select(hit.dataset.oid); }
      if (!P.size) drag = null;
    };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    st.addEventListener('keydown', (e) => {
      const hit = e.target.closest && e.target.closest('.pq-hit');
      if (hit && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(hit.dataset.oid); }
    });
    st.addEventListener('focusin', (e) => {   // Tab ไปที่วัตถุนอกจอ (ตอนซูม) → เลื่อนมาให้เห็น
      const hit = e.target.closest && e.target.closest('.pq-hit'); if (!hit || S.z.s <= 1) return;
      const o = S.d.objects.find((x) => x.id === hit.dataset.oid); if (o) centerOn(o);
    });
  }
  function bindBar() {
    const f = document.getElementById('pq-ans'); if (!f) return;
    f.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    document.getElementById('pq-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') { S.sel = null; refreshHits(); e.target.blur(); } });
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', placeBar); window.visualViewport.addEventListener('scroll', placeBar); }
    placeBar();
  }
  /** มือถือ: ช่องตอบลอยเหนือคีย์บอร์ด (visualViewport) · ภาพยังเลื่อน/ซูมได้ตามปกติ */
  function placeBar() {
    const f = document.getElementById('pq-ans'); const vv = window.visualViewport; if (!f) return;
    const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    f.style.setProperty('--pq-kb', `${kb}px`);
    document.documentElement.classList.toggle('pq-kb-open', kb > 80);
  }
  function teardownBar() {
    document.documentElement.classList.remove('pq-kb-open');
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', placeBar); window.visualViewport.removeEventListener('scroll', placeBar); }
  }

  document.addEventListener('click', async (e) => {
    const el = root(); if (!el || !el.contains(e.target)) return;
    const t = e.target;
    if (t.closest('[data-pq-nav]')) { App().navigateTo(t.closest('[data-pq-nav]').dataset.pqNav); return; }
    if (t.closest('[data-pq-hub]')) { openHub(); return; }
    const op = t.closest('[data-pq-open]'); if (op) { openScene(op.dataset.pqOpen); return; }
    if (!S) return;
    const zb = t.closest('[data-pq-zoom]'); if (zb) { zoomAt(Number(zb.dataset.pqZoom) > 0 ? 1.4 : 1 / 1.4); return; }
    if (t.closest('[data-pq-fit]')) { S.z = { s: 1, x: 0, y: 0 }; applyZoom(); return; }
    if (t.closest('[data-pq-find]')) {
      const id = nextOne();
      if (!id) { fb('ตอบครบทุกชิ้นแล้ว', 'ok'); return; }
      select(id, { center: true });
      const g = root().querySelector(`.pq-obj[data-oid="${CSS.escape(id)}"]`); if (g) { g.classList.add('is-flash'); setTimeout(() => g.classList.remove('is-flash'), 1300); }
      return;
    }
    { const k = t.closest('[data-pq-key]'); if (k) { if (!k.disabled) typeKey(k.dataset.pqKey); return; } }
    if (t.closest('[data-pq-hint]')) { askHint(); return; }
    if (t.closest('[data-pq-next]')) { const id = nextOne(); if (id) select(id, { center: true }); return; }
    if (t.closest('[data-pq-replay]')) {
      try { S.d = await api(`/${encodeURIComponent(S.d.id)}/replay`, { method: 'POST' }); S.sel = null; S.result = null; S.z = { s: 1, x: 0, y: 0 }; renderPlay(); }
      catch (err) { App().toast((err && err.message) || 'เริ่มใหม่ไม่สำเร็จ', 'error'); }
    }
  });
  window.addEventListener('resize', () => { if (S && document.getElementById('pq-world')) applyZoom(); });

  /* ---------------- การ์ดในล็อบบี้ (หมวด "กิจกรรม" หน้าแรก) ---------------- */
  async function homeCard() {
    const slot = document.getElementById('home-pq-slot'); if (!slot) return;
    let d; try { d = await api(''); } catch (_) { slot.innerHTML = ''; return; }
    const done = d.scenes.filter((s) => s.completed).length; const total = d.scenes.length;
    const cur = d.scenes.find((s) => s.found && !s.completed) || d.scenes.find((s) => !s.completed);
    slot.innerHTML = `<button type="button" class="pq-home" data-pq-home aria-label="Picture Quest — ${cur ? (cur.found ? 'เล่นต่อ' : 'เริ่ม') : 'ดูด่าน'}">
      <span class="pq-home-art">${ICON('image', 'icon icon-lg')}</span>
      <span class="pq-home-body"><span class="pq-kicker">PICTURE QUEST</span><b>แตะภาพ พิมพ์ศัพท์</b>
        <small>${cur ? `${esc(cur.title)} ${cur.found}/${cur.total} ชิ้น · ` : ''}ผ่านแล้ว ${done}/${total} ด่าน</small></span>
      <span class="pq-home-go">${ICON(cur ? 'play' : 'circle-check', 'icon icon-sm')}<span>${cur ? (cur.found ? 'เล่นต่อ' : 'เริ่ม') : 'ดูด่าน'}</span></span></button>`;
    slot.querySelector('[data-pq-home]').addEventListener('click', () => { if (cur) { App().navigateTo('picquest'); setTimeout(() => openScene(cur.id), 0); } else App().navigateTo('picquest'); });
  }
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id === 'screen-home') homeCard(); });

  function open(param) { if (param) openScene(decodeURIComponent(param)); else openHub(); }
  window.EQPicQuest = { open, homeCard, _state: () => S };
}());
