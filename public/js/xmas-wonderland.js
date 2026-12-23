/*
  v1.33.0 Christmas Wonderland 2026 — runtime ของธีมคริสต์มาส (window.EQWonderland)
  ทำงานเฉพาะเมื่อ <html data-skin="christmas"> (ธีมเทศกาลอัตโนมัติ หรือธีมถาวร christmas-2026 — ใช้ skin เดียวกัน
  ผู้ที่มีธีมคริสต์มาสเดิมจึงได้เวอร์ชันใหม่ทันที ไม่ต้องรับ/ซื้อใหม่)
  - ฉากหลังหลายชั้น (#xw-scene): ท้องฟ้า/ภูเขา → หมู่บ้าน → ต้นคริสต์มาส → หิมะ/กิ่งสนหน้า · Parallax ตามการเลื่อนหน้า (+เมาส์ ระดับสูง)
  - หน้าที่ต้องใช้สมาธิ (บทเรียน/แบบฝึก/Ranked) → ฉากสงบ (data-xw-scene="quiet": ฉากจาง ไม่มีชั้นหน้า)
  - ระดับเอฟเฟกต์ ต่ำ/กลาง/สูง (eq_xm_level ในเครื่อง) · ปิดเอฟเฟกต์เคลื่อนไหว (eq_fest_fx) / reduced-motion → ภาพนิ่ง
  - ไฟประดับ + ลูกบอลแกว่งใต้แถบบน · ซานตาคลอสบนรถเลื่อนผ่านท้องฟ้าในล็อบบี้เป็นครั้งคราว (ระดับกลาง/สูง)
  - เปลี่ยนเป็นธีมคริสต์มาส → ทรานซิชันเกล็ดหิมะ + แสงทอง (สั้น ๆ ไม่ต้องรีเฟรช)
  แอนิเมชันใช้ transform/opacity · หยุดเมื่อแท็บถูกซ่อน · ไม่ทำอะไรเลยถ้าไม่ใช่ธีมคริสต์มาส
*/
(function () {
  'use strict';
  const root = document.documentElement;
  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pref = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const setPref = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* โหมดส่วนตัว */ } };
  const LEVELS = ['low', 'medium', 'high'];
  const level = () => (LEVELS.includes(pref('eq_xm_level')) ? pref('eq_xm_level') : 'medium');
  const still = () => reducedMq.matches || pref('eq_fest_fx') === 'off';
  const isXmas = () => root.dataset.skin === 'christmas';
  // หน้าที่ต้องอ่าน/ทำแบบฝึก (กฎเดียวกับ snow-fx.js) → ฉากสงบ
  const FULL = new Set(['screen-home', 'screen-christmas', 'screen-shop', 'screen-play', 'screen-festival', 'screen-event', 'screen-profile', 'screen-wardrobe']);
  const QUIET_RE = /(ranked-match|quiz|match|battle-(play|lobby|result)|lesson|placement|assessment|tcas|endless|draw|speak|toeic|listen|grammar-(lesson|quiz|result)|c2-|graded|flash|review|write|exam|game|test|study|practice|dictation|reader|vocab-card|gl-(writing|topic|mistakes|practice|placement)|work|path)/;
  let screenId = null;
  let scene = null; let layers = null; let raf = 0; let sleighTimer = 0; let mx = 0; let my = 0;
  const stats = { parallaxFrames: 0, sleighRuns: 0 };

  function build() {
    scene = document.createElement('div');
    scene.id = 'xw-scene'; scene.setAttribute('aria-hidden', 'true');
    scene.innerHTML = `<div class="xw-l xw-sky"></div><div class="xw-l xw-stars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="xw-l xw-village"></div><div class="xw-l xw-tree"><i class="xw-tree-star"></i></div><div class="xw-l xw-front"></div>`;
    document.body.prepend(scene);
    layers = { sky: scene.querySelector('.xw-sky'), village: scene.querySelector('.xw-village'), tree: scene.querySelector('.xw-tree'), front: scene.querySelector('.xw-front'), stars: scene.querySelector('.xw-stars') };
  }
  // ไฟประดับ + ลูกบอลประดับแกว่งใต้แถบบน (ตกแต่งล้วน ไม่รับการแตะ)
  function decorate() {
    const hud = document.getElementById('hud');
    if (hud && !hud.querySelector('.xw-baubles')) {
      const b = document.createElement('div'); b.className = 'xw-baubles'; b.setAttribute('aria-hidden', 'true');
      b.innerHTML = ['r', 'g', 's', 'r', 'g'].map((c, i) => `<i class="xw-bauble is-${c}" style="--i:${i}"></i>`).join('');
      hud.appendChild(b);
    }
    const nav = document.getElementById('bottom-nav');
    if (nav && !nav.querySelector('.xw-navlights')) {
      const l = document.createElement('div'); l.className = 'xw-navlights'; l.setAttribute('aria-hidden', 'true'); nav.appendChild(l);
      const h = document.createElement('div'); h.className = 'xw-holly'; h.setAttribute('aria-hidden', 'true'); nav.appendChild(h);
    }
    const hl = document.querySelector('#home-lobby .hl-bg');
    if (hl && !hl.querySelector('.xw-sleigh')) {
      const s = document.createElement('span'); s.className = 'xw-sleigh'; hl.appendChild(s);
    }
  }
  function undecorate() {
    document.querySelectorAll('.xw-baubles, .xw-navlights, .xw-holly, .xw-sleigh').forEach((e) => e.remove());
  }

  function sceneMode() {
    if (!screenId) return 'calm';
    if (FULL.has(screenId)) return 'full';
    if (QUIET_RE.test(screenId)) return 'quiet';
    return 'calm';
  }
  function apply() {
    if (!isXmas()) { teardown(); return; }
    if (!scene) build();
    decorate();
    root.dataset.xwlvl = level();
    if (still()) root.dataset.xwStill = '1'; else delete root.dataset.xwStill;
    root.dataset.xwScene = sceneMode();
    syncSettings();
    schedule();
    tick();
  }
  function teardown() {
    if (scene) { scene.remove(); scene = null; layers = null; }
    undecorate();
    delete root.dataset.xwlvl; delete root.dataset.xwStill; delete root.dataset.xwScene;
    clearTimeout(sleighTimer); sleighTimer = 0;
  }

  /* ---------- Parallax: เลื่อนหน้า (กลาง/สูง) + เมาส์ (สูง) · transform อย่างเดียว ---------- */
  const DEPTH = { sky: 0.02, village: 0.06, tree: 0.1, front: 0.16 };
  function tick() {
    if (raf || !layers) return;
    raf = requestAnimationFrame(() => {
      raf = 0; if (!layers) return;
      const lv = level(); const move = !still() && lv !== 'low';
      const y = move ? Math.min(window.scrollY || 0, 1600) : 0;
      const px = move && lv === 'high' ? mx : 0; const py = move && lv === 'high' ? my : 0;
      for (const k of Object.keys(DEPTH)) {
        const d = DEPTH[k];
        layers[k].style.transform = `translate3d(${(px * d * 60).toFixed(1)}px, ${(-y * d + py * d * 30).toFixed(1)}px, 0)`;
      }
      stats.parallaxFrames++;
    });
  }
  window.addEventListener('scroll', () => { if (scene) tick(); }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (!scene || e.pointerType !== 'mouse' || level() !== 'high' || still()) return;
    mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; tick();
  }, { passive: true });

  /* ---------- ซานตาคลอส + รถเลื่อน (ล็อบบี้ · เป็นครั้งคราว) ---------- */
  function schedule() {
    clearTimeout(sleighTimer); sleighTimer = 0;
    if (!isXmas() || still() || level() === 'low' || document.hidden) return;
    const wait = (level() === 'high' ? 25 : 45) * 1000 + Math.random() * 25000;
    sleighTimer = setTimeout(() => { flySleigh(); schedule(); }, sleighTimer === 0 && !stats.sleighRuns ? 6000 : wait);
  }
  function flySleigh() {
    const s = document.querySelector('#home-lobby .xw-sleigh');
    if (!s || screenId !== 'screen-home' || still()) return;
    const r = s.parentElement.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;   // ไม่อยู่บนจอ = ไม่เล่น
    s.classList.remove('is-flying'); void s.offsetWidth; s.classList.add('is-flying');
    stats.sleighRuns++;
    if (window.EQAudio && level() === 'high') { try { window.EQAudio.sfx('xmas_sleigh'); } catch (_) { /* - */ } }
  }
  document.addEventListener('animationend', (e) => { if (e.target.classList && e.target.classList.contains('xw-sleigh')) e.target.classList.remove('is-flying'); });

  /* ---------- ทรานซิชันตอนเปลี่ยนเป็นธีมคริสต์มาส ---------- */
  function celebrate() {
    if (reducedMq.matches) return;
    const ov = document.createElement('div');
    ov.className = 'xw-switch'; ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = `<i class="xw-switch-glow"></i>${Array.from({ length: 26 }, (_, k) => `<i class="xw-switch-flake" style="--x:${(k * 37) % 100}%;--d:${(k % 7) * 60}ms;--s:${6 + (k % 4) * 4}px"></i>`).join('')}`;
    document.body.appendChild(ov);
    setTimeout(() => ov.remove(), 1700);
    if (window.EQAudio) { try { window.EQAudio.sfx('xmas_magic'); } catch (_) { /* - */ } }
  }

  /* ---------- การตั้งค่า: ระดับเอฟเฟกต์ ---------- */
  const NOTE = {
    low: 'ฉากนิ่ง ไฟประดับไม่กะพริบ ไม่มีซานตาคลอส — ประหยัดแบตที่สุด',
    medium: 'ฉากขยับตามการเลื่อนหน้า ไฟกะพริบนุ่ม ๆ ซานตาคลอสผ่านเป็นครั้งคราว',
    high: 'ทุกอย่างในระดับกลาง + ฉากขยับตามเมาส์ ประกายทองมากขึ้น และเสียงกระดิ่งรถเลื่อน',
  };
  function syncSettings() {
    const box = document.getElementById('xw-level'); if (!box) return;
    box.hidden = !isXmas();
    const lv = level();
    box.querySelectorAll('[data-xw-level]').forEach((b) => { const on = b.dataset.xwLevel === lv; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); });
    const n = document.getElementById('xw-level-note'); if (n) n.textContent = still() ? 'ตอนนี้ปิดเอฟเฟกต์เคลื่อนไหวอยู่ (หรือเครื่องตั้งค่าลดการเคลื่อนไหว) — ฉากเป็นภาพนิ่ง' : NOTE[lv];
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-xw-level]'); if (!b) return;
    setPref('eq_xm_level', b.dataset.xwLevel === 'medium' ? null : b.dataset.xwLevel);
    apply();
    if (window.EQApp && window.EQApp.toast) window.EQApp.toast(`ระดับเอฟเฟกต์คริสต์มาส: ${b.textContent.trim()}`, 'success');
  });
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'fest-fx-toggle') setTimeout(apply, 0); });

  window.addEventListener('eq:screen', (e) => { screenId = e.detail && e.detail.id; if (isXmas()) { root.dataset.xwScene = sceneMode(); decorate(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(sleighTimer); sleighTimer = 0; } else if (isXmas()) schedule(); });
  reducedMq.addEventListener?.('change', apply);
  let lastSkin = root.dataset.skin;
  new MutationObserver(() => { if (root.dataset.skin !== lastSkin) { lastSkin = root.dataset.skin; apply(); } }).observe(root, { attributes: true, attributeFilter: ['data-skin'] });
  const vis = () => { const s = [...document.querySelectorAll('.screen')].find((x) => !x.classList.contains('hidden')); return s ? s.id : null; };
  const boot = () => { screenId = vis(); apply(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();

  window.EQWonderland = { celebrate, refresh: apply, flySleigh, level, _stats: () => ({ ...stats, scene: Boolean(scene), mode: root.dataset.xwScene, level: level(), still: still() }) };
})();
