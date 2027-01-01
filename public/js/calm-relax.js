/* =====================================================================
   v1.43.0 จุดพักใจ — กิจกรรมผ่อนคลายที่เลือกทำเอง (window.EQCalmRelax)
   - หายใจผ่อนคลาย (Gentle Breathing): เข้า 4 · ค้าง 2 · ออก 6 วินาที × 5 รอบ · หยุดได้ทุกเมื่อ · ลดการเคลื่อนไหว = ข้อความนับถอยหลังอย่างเดียว
   - ชมดาว (Stargazing): กล้องเงยมองท้องฟ้า (ดาวเห็นชัดช่วงกลางคืนของเกม) · ขยับตัวละครหรือกดปุ่ม = เลิกชม
   - เสียงธรรมชาติ (Nature Sounds): สังเคราะห์สดด้วย Web Audio (ลม · ลำธาร · จิ้งหรีดตอนกลางคืน) ไม่มีไฟล์เสียงของผู้อื่น · ปรับเสียงได้ · จำค่าในเครื่อง
   - Reflect & Reset (ปีใหม่): เลือกประโยคภาษาอังกฤษให้กำลังใจตัวเอง / เขียนสิ่งที่อยากเรียนรู้ — เก็บในเครื่องนี้เท่านั้น (localStorage) ไม่ส่งไปที่ใด ลบได้
   ทุกอย่างไม่บังคับ ไม่ให้รางวัล/คะแนน ไม่มีการเปรียบเทียบ และไม่เก็บข้อมูลอารมณ์ที่เซิร์ฟเวอร์
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, cls = 'icon icon-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${n}"></use></svg>`;
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* โหมดส่วนตัว */ } } };
  const R = { root: null, g3: null, panel: null, breath: null, gaze: false, audio: null };

  const NOTES = [
    ['I am doing my best, and that is enough.', 'ฉันทำดีที่สุดแล้ว และแค่นั้นก็พอ'],
    ['Small steps every day add up.', 'ก้าวเล็ก ๆ ทุกวันรวมกันเป็นเรื่องใหญ่'],
    ['It is okay to rest. I can try again tomorrow.', 'พักได้นะ พรุ่งนี้ค่อยลองใหม่'],
    ['Mistakes help me learn.', 'ความผิดพลาดช่วยให้ฉันได้เรียนรู้'],
    ['I am proud of how far I have come.', 'ภูมิใจกับเส้นทางที่ผ่านมา'],
    ['This year, I will be kind to myself.', 'ปีนี้จะใจดีกับตัวเอง'],
  ];

  function init(root, g3) { R.root = root; R.g3 = g3; }
  function panelHtml() {
    const nat = R.audio && R.audio.on;
    const vol = Number(ls.get('eq_calm_nature_vol') || 0.5);
    return `<div class="cl-board-head"><b>${icon('wind')} พักผ่อน</b><button type="button" class="cl-iconbtn sm" data-rx="close" aria-label="ปิด">${icon('x', 'icon')}</button></div>
      <p class="cl-rx-sub">เลือกทำได้ตามใจ ไม่มีคะแนน ไม่ต้องทำครบ</p>
      <div class="cl-rx-list">
        <button type="button" class="cl-rx-item" data-rx="breath">${icon('wind')}<span><b>หายใจผ่อนคลาย</b><small lang="en">Gentle Breathing · 1 นาที</small></span></button>
        <button type="button" class="cl-rx-item" data-rx="gaze" aria-pressed="${R.gaze ? 'true' : 'false'}">${icon('sparkles')}<span><b>${R.gaze ? 'เลิกชมดาว' : 'ชมดาว'}</b><small lang="en">Stargazing · เห็นดาวชัดตอนกลางคืนในเกม</small></span></button>
        <div class="cl-rx-item is-row">${icon('leaf')}<span><b>เสียงธรรมชาติ</b><small lang="en">Nature Sounds · ลม · ลำธาร · จิ้งหรีด</small></span>
          <button type="button" class="cl-rx-sw" role="switch" data-rx="nature" aria-checked="${nat ? 'true' : 'false'}" aria-label="เปิดเสียงธรรมชาติ"><i></i></button></div>
        <label class="cl-rx-vol" ${nat ? '' : 'hidden'}>ระดับเสียง <input type="range" min="0" max="1" step="0.05" value="${vol}" data-rx="vol" aria-label="ระดับเสียงธรรมชาติ"></label>
        <button type="button" class="cl-rx-item" data-rx="reflect">${icon('star')}<span><b>Reflect &amp; Reset</b><small>เลือกประโยคให้กำลังใจตัวเอง · เก็บในเครื่องนี้เท่านั้น</small></span></button>
      </div>`;
  }
  function open() {
    if (!R.root) return;
    let p = R.root.querySelector('#cl-relax');
    if (!p) { p = document.createElement('div'); p.id = 'cl-relax'; p.className = 'cl-board cl-rx'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'พักผ่อน'); R.root.querySelector('#cl-stage').appendChild(p); }
    p.hidden = false; p.innerHTML = panelHtml(); R.panel = p;
    const f = p.querySelector('.cl-rx-item'); if (f) f.focus();
  }
  function close() { if (R.panel) R.panel.hidden = true; }
  function isOpen() { return Boolean(R.panel && !R.panel.hidden); }
  function toggle() { if (isOpen()) close(); else open(); }

  /* ---------- หายใจผ่อนคลาย ---------- */
  const PHASES = [['หายใจเข้า', 'Breathe in', 4], ['ค้างไว้', 'Hold', 2], ['หายใจออก', 'Breathe out', 6]];
  function breathStart() {
    close(); breathStop();
    const ov = document.createElement('div'); ov.className = 'cl-breath'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'หายใจผ่อนคลาย');
    ov.innerHTML = `<div class="cl-breath-orb${reduce() ? ' is-still' : ''}" aria-hidden="true"></div><p class="cl-breath-t" role="status" aria-live="polite"></p><p class="cl-breath-n"></p>
      <button type="button" class="cl-breath-x" data-rx="breath-x">${icon('x')} หยุด</button>`;
    R.root.querySelector('#cl-stage').appendChild(ov);
    const B = { ov, cycle: 0, idx: -1, left: 0, timer: null }; R.breath = B;
    const step = () => {
      if (R.breath !== B) return;
      if (B.left <= 0) {
        B.idx += 1; if (B.idx >= PHASES.length) { B.idx = 0; B.cycle += 1; }
        if (B.cycle >= 5) { ov.querySelector('.cl-breath-t').innerHTML = 'เสร็จแล้ว <span lang="en">Well done.</span>'; ov.querySelector('.cl-breath-n').textContent = ''; B.timer = setTimeout(breathStop, 2200); return; }
        const [th, en, sec] = PHASES[B.idx]; B.left = sec;
        ov.querySelector('.cl-breath-t').innerHTML = `${esc(th)} <span lang="en">${esc(en)}</span>`;
        const orb = ov.querySelector('.cl-breath-orb'); void orb.offsetWidth; orb.style.transitionDuration = `${sec}s`; orb.dataset.phase = String(B.idx);
      }
      ov.querySelector('.cl-breath-n').textContent = `${B.left} · รอบ ${B.cycle + 1}/5`;
      B.left -= 1; B.timer = setTimeout(step, 1000);
    };
    step();
    ov.querySelector('.cl-breath-x').focus();
  }
  function breathStop() { const B = R.breath; if (!B) return; clearTimeout(B.timer); B.ov.remove(); R.breath = null; }

  /* ---------- ชมดาว ---------- */
  function setGaze(on) {
    R.gaze = Boolean(on);
    if (R.g3 && R.g3.setGaze) R.g3.setGaze(R.gaze);
    let b = R.root && R.root.querySelector('#cl-gaze-x');
    if (R.gaze && R.root && !b) { b = document.createElement('button'); b.type = 'button'; b.id = 'cl-gaze-x'; b.className = 'cl-gaze-x'; b.dataset.rx = 'gaze'; b.innerHTML = `${icon('x')} เลิกชมดาว`; R.root.querySelector('#cl-stage').appendChild(b); }
    if (!R.gaze && b) b.remove();
    if (isOpen()) open();
  }

  /* ---------- เสียงธรรมชาติ (สังเคราะห์ด้วย Web Audio) ---------- */
  function noiseBuf(ctx, seconds = 4) {
    const n = ctx.sampleRate * seconds; const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0;
    for (let i = 0; i < n; i += 1) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2) * 0.35; }   // pink-ish
    return b;
  }
  function natureOn() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { App() && App().toast('เบราว์เซอร์นี้ไม่รองรับเสียงสังเคราะห์', 'info'); return; }
    if (R.audio && R.audio.on) return;
    const ctx = (R.audio && R.audio.ctx) || new AC();
    const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const nodes = [];
    const src = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); nodes.push(s); return s; };
    const nb = noiseBuf(ctx);
    // ลม: เสียงซ่าทุ้ม + ความดังขึ้นลงช้า ๆ
    const w = src(nb); const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 420; const wg = ctx.createGain(); wg.gain.value = 0.35;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.2; lfo.connect(lg); lg.connect(wg.gain); lfo.start(); nodes.push(lfo);
    w.connect(wl); wl.connect(wg); wg.connect(master);
    // ลำธาร: แบนด์พาสสูงกว่า + ระลอกเร็ว
    const s2 = src(nb); s2.playbackRate.value = 1.7; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8; const sg = ctx.createGain(); sg.gain.value = 0.22;
    const l2 = ctx.createOscillator(); l2.frequency.value = 0.9; const l2g = ctx.createGain(); l2g.gain.value = 0.06; l2.connect(l2g); l2g.connect(sg.gain); l2.start(); nodes.push(l2);
    s2.connect(bp); bp.connect(sg); sg.connect(master);
    R.audio = { ctx, master, nodes, on: true, chirp: null };
    // จิ้งหรีด (เฉพาะกลางคืนของเกม): เสียงสั้นเป็นจังหวะ
    const chirp = () => {
      if (!R.audio || !R.audio.on) return;
      const night = R.g3 && R.g3.isNight ? R.g3.isNight() : (new Date().getHours() >= 18 || new Date().getHours() < 6);
      if (night) {
        const t0 = ctx.currentTime;
        for (let k = 0; k < 3; k += 1) {
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 300; const g = ctx.createGain(); g.gain.value = 0;
          g.gain.setValueAtTime(0, t0 + k * 0.09); g.gain.linearRampToValueAtTime(0.035, t0 + k * 0.09 + 0.02); g.gain.linearRampToValueAtTime(0, t0 + k * 0.09 + 0.06);
          o.connect(g); g.connect(master); o.start(t0 + k * 0.09); o.stop(t0 + k * 0.09 + 0.08);
        }
      }
      R.audio.chirp = setTimeout(chirp, 900 + Math.random() * 1600);
    };
    chirp();
    if (ctx.state === 'suspended') ctx.resume();
    const vol = Number(ls.get('eq_calm_nature_vol') || 0.5);
    master.gain.linearRampToValueAtTime(vol, ctx.currentTime + 1.2);
    ls.set('eq_calm_nature', 'on');
  }
  function natureOff(remember = true) {
    const A = R.audio; if (!A || !A.on) { if (remember) ls.set('eq_calm_nature', null); return; }
    A.on = false; clearTimeout(A.chirp);
    try { A.master.gain.linearRampToValueAtTime(0, A.ctx.currentTime + 0.4); } catch (_) { /* ปิดแล้ว */ }
    setTimeout(() => { A.nodes.forEach((n) => { try { n.stop(); } catch (_) { /* หยุดแล้ว */ } }); try { A.master.disconnect(); } catch (_) { /* */ } }, 500);
    if (remember) ls.set('eq_calm_nature', null);
  }
  function setVol(v) { ls.set('eq_calm_nature_vol', String(v)); if (R.audio && R.audio.on) R.audio.master.gain.setTargetAtTime(v, R.audio.ctx.currentTime, 0.1); }

  /* ---------- Reflect & Reset (เก็บในเครื่องนี้เท่านั้น) ---------- */
  function reflectOpen() {
    const p = R.panel; if (!p) return;
    const note = ls.get('eq_calm_reflect_note'); const learn = ls.get('eq_calm_reflect_learn') || '';
    p.innerHTML = `<div class="cl-board-head"><b>${icon('star')} Reflect &amp; Reset</b><button type="button" class="cl-iconbtn sm" data-rx="back" aria-label="กลับ">${icon('arrow-left', 'icon')}</button></div>
      <p class="cl-rx-sub">${icon('lock')} เก็บในเครื่องนี้เท่านั้น ไม่ส่งไปที่ใด ไม่มีใครเห็น และลบได้ทุกเมื่อ · ข้ามได้ ไม่ต้องตอบ</p>
      <p class="cl-rx-h">เลือกประโยคให้กำลังใจตัวเองวันนี้</p>
      <div class="cl-rx-notes" role="radiogroup" aria-label="ประโยคให้กำลังใจ">${NOTES.map(([en, th], i) => `<button type="button" role="radio" aria-checked="${String(note) === String(i) ? 'true' : 'false'}" class="cl-rx-note${String(note) === String(i) ? ' is-on' : ''}" data-rx-note="${i}"><b lang="en">${esc(en)}</b><small>${esc(th)}</small></button>`).join('')}</div>
      <label class="cl-rx-h" for="cl-rx-learn">สิ่งที่อยากเรียนรู้ในปีใหม่ (ไม่บังคับ)</label>
      <textarea id="cl-rx-learn" class="cl-rx-ta" maxlength="300" rows="3" placeholder="เช่น I want to speak English with confidence.">${esc(learn)}</textarea>
      <div class="cl-rx-act"><button type="button" class="btn btn-primary btn-sm" data-rx="learn-save">${icon('check')} บันทึกในเครื่อง</button><button type="button" class="btn btn-ghost btn-sm" data-rx="reflect-clear">${icon('trash-2')} ลบทั้งหมด</button></div>`;
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-rx], [data-rx-note]');
    if (!t || !R.root || !R.root.contains(t)) return;
    const k = t.dataset.rx;
    if (t.dataset.rxNote !== undefined) { ls.set('eq_calm_reflect_note', t.dataset.rxNote); reflectOpen(); App() && App().toast(NOTES[Number(t.dataset.rxNote)][0], 'success'); return; }
    if (k === 'close') close();
    else if (k === 'breath') breathStart();
    else if (k === 'breath-x') breathStop();
    else if (k === 'gaze') { setGaze(!R.gaze); if (R.gaze) { close(); const night = R.g3 && R.g3.isNight ? R.g3.isNight() : true; App() && App().toast(night ? 'ชมดาวอยู่ — ขยับตัวละครหรือกด "เลิกชมดาว" เพื่อกลับ' : 'ตอนนี้ในเกมยังเป็นกลางวัน ดาวจะชัดหลังพระอาทิตย์ตก (ตามเวลาไทย) — ชมฟ้าไปก่อนได้', 'info'); } }
    else if (k === 'nature') { if (R.audio && R.audio.on) natureOff(); else natureOn(); open(); }
    else if (k === 'reflect') reflectOpen();
    else if (k === 'back') open();
    else if (k === 'learn-save') { const v = (R.root.querySelector('#cl-rx-learn') || {}).value || ''; ls.set('eq_calm_reflect_learn', v.trim() ? v.trim().slice(0, 300) : null); App() && App().toast('บันทึกไว้ในเครื่องนี้แล้ว', 'success'); }
    else if (k === 'reflect-clear') { ls.set('eq_calm_reflect_note', null); ls.set('eq_calm_reflect_learn', null); reflectOpen(); App() && App().toast('ลบแล้ว', 'success'); }
  });
  document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.rx === 'vol') setVol(Number(e.target.value)); });
  // ขยับตัวละคร = เลิกชมดาว
  document.addEventListener('keydown', (e) => { if (R.gaze && /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|Escape)$/.test(e.code)) setGaze(false); if (e.code === 'Escape' && R.breath) breathStop(); });
  document.addEventListener('pointerdown', (e) => { if (R.gaze && e.target.closest && e.target.closest('.cl-joy')) setGaze(false); });

  /** ออกจากจุดพักใจ: หยุดทุกอย่าง (เสียงหยุดแต่จำค่าที่เลือกไว้) */
  function stop() { breathStop(); if (R.gaze) setGaze(false); natureOff(false); close(); }
  /** เข้าจุดพักใจ: เปิดเสียงธรรมชาติต่อถ้าเคยเปิดไว้ (ต้องมีการแตะ/กดจากผู้ใช้ก่อน ตามกติกาเบราว์เซอร์) */
  function resume() { if (ls.get('eq_calm_nature') === 'on') { const go = () => { document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true); if (R.root && !(R.audio && R.audio.on)) natureOn(); }; document.addEventListener('pointerdown', go, true); document.addEventListener('keydown', go, true); } }

  window.EQCalmRelax = { init, open, close, toggle, isOpen, stop, resume, gaze: (on) => setGaze(on), gazing: () => Boolean(R.gaze), _R: R };
}());
