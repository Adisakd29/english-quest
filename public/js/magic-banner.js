/*
  v1.33.0 Christmas Magic Words — แบนเนอร์กราฟิกเคลื่อนไหว (window.EQMagicBanner)
  - ใช้ใน Event Carousel (สไลด์แรกระหว่างกิจกรรม) และหน้ากิจกรรมคริสต์มาส (#/christmas)
  - แยกเลเยอร์: พื้นหลัง (.xmb-bg) · ภาพประกอบ (.xmb-art: SVG + ภาพตัวอย่างธีมจริง) · เอฟเฟกต์ (.xmb-fx: หิมะ/ประกาย) · ข้อความ (.xmb-text)
  - ทั้งแบนเนอร์กดได้ (ปุ่มโปร่งใสคลุมทั้งแบนเนอร์ ไม่มีปุ่มแยก):
      ยังไม่รับ → เปิดแชทโลกพร้อมข้อความอวยพรที่แก้ไขได้ (ผู้เล่นกดส่งเอง)
      รับแล้ว   → เปิดคลังธีม (โปรไฟล์ → การแสดงผล)
  - หยุดแอนิเมชันเมื่อไม่อยู่บนจอ (IntersectionObserver) / แท็บถูกซ่อน · เคารพ prefers-reduced-motion
  - ไม่ใช้อีโมจิ · ภาพตัวอย่างธีมเป็นภาพหน้าจอธีมคริสต์มาสจริงของเกม (WebP/AVIF, 1x/2x)
*/
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICON = (n, c = 'icon icon-sm') => `<svg class="${c}" aria-hidden="true"><use href="assets/icons/icons.svg#${n}"></use></svg>`;
  const SAMPLE = 'Merry Christmas, everyone! Wishing you a happy holiday!';
  const ST = { status: null, loading: null };

  /* ---------- ภาพประกอบ: เวที 420×300 แยกเป็น SVG หลายชั้น ----------
     ส่วนที่ขยับ (ไฟกะพริบ ดาว กระดิ่ง ของขวัญ ริบบิ้น แสงกล่อง) เป็น SVG แยกชิ้น และขยับทั้งชิ้นด้วย transform/opacity
     → เบราว์เซอร์คอมโพสิตบน GPU ไม่ต้องวาด SVG ใหม่ทุกเฟรม (ภาพฉากหลักวาดครั้งเดียว) */
  const VW = 420; const VH = 300;
  const pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
  /** วาง SVG ชิ้นย่อยตามพิกัดเวที (x, y, w, h) */
  const piece = (cls, x, y, w, h, body, style = '') => `<svg class="xmb-pc ${cls}" viewBox="${x} ${y} ${w} ${h}" style="left:${pct(x, VW)};top:${pct(y, VH)};width:${pct(w, VW)};height:${pct(h, VH)};${style}" aria-hidden="true" focusable="false">${body}</svg>`;
  const GOLD = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".5" stop-color="#F2C14E"/><stop offset="1" stop-color="#B7832F"/></linearGradient>`;
  let uid = 0;
  function giftPiece(x, y, w, h, body, band, cls, d) {
    const g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${body}"/>
      <rect x="${x}" y="${y}" width="${w * 0.35}" height="${h}" rx="3" fill="#fff" opacity=".14"/><rect x="${x + w * 0.72}" y="${y}" width="${w * 0.28}" height="${h}" fill="#000" opacity=".16"/>
      <rect x="${x - 3}" y="${y - 9}" width="${w + 6}" height="11" rx="2.5" fill="${body}"/><rect x="${x - 3}" y="${y - 9}" width="${w + 6}" height="4" rx="2" fill="#fff" opacity=".22"/>
      <rect x="${x + w / 2 - 4}" y="${y - 9}" width="8" height="${h + 9}" fill="${band}"/>
      <path d="M${x + w / 2} ${y - 9} c-12 -14 -24 -6 -14 0z M${x + w / 2} ${y - 9} c12 -14 24 -6 14 0z" fill="${band}"/>`;
    return piece(`xmb-gift ${cls}`, x - 4, y - 24, w + 8, h + 25, g, `--d:${d}s`);
  }
  /** ริบบิ้นคลื่นต่อเนื่อง (คาบ 210) กว้าง 2 เท่าเวที — เลื่อนซ้าย 50% วนไม่มีรอยต่อ */
  function ribbonPath() {
    const top = []; const bot = [];
    for (let x = 0; x <= 840; x += 10) {
      const yy = 22 + 9 * Math.sin((x / 210) * Math.PI * 2);
      const th = 13 + 3 * Math.cos((x / 210) * Math.PI * 2);
      top.push(`${x} ${yy.toFixed(1)}`); bot.unshift(`${x} ${(yy + th).toFixed(1)}`);
    }
    return `M${top.join(' L')} L${bot.join(' L')} Z`;
  }
  const RIB = ribbonPath();
  function artHtml(claimed) {
    const k = ++uid; const gt = `xmbt${k}`; const gg = `xmbg${k}`;
    const base = `<svg class="xmb-pc xmb-base" viewBox="0 0 ${VW} ${VH}" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="${gg}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE7A3" stop-opacity=".5"/><stop offset="1" stop-color="#FFE7A3" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="160" cy="170" rx="130" ry="120" fill="url(#${gg})"/>
      <ellipse cx="250" cy="272" rx="190" ry="14" fill="#04140C" opacity=".45"/>
      <path d="M30 0 V26 M54 0 V18" stroke="#E9C46A" stroke-width="1.5"/>
    </svg>`;
    // v1.33.0 ต้นคริสต์มาสแบบละเอียด (ภาพจาก scripts/xmas-wonderland · เดิมเป็นสามเหลี่ยมซ้อน) + ไฟ 2 ชุดกะพริบสลับ + แสงดาวบนยอด
    const at = `left:${pct(55, VW)};top:${pct(22, VH)};width:${pct(193, VW)};height:${pct(262, VH)}`;
    const W = '/img/christmas/wonderland/';
    const treeImg = `<picture class="xmb-pc xmb-treeimg" style="${at}"><source type="image/avif" srcset="${W}tree-banner.avif 1x, ${W}tree-banner@2x.avif 2x"><img src="${W}tree-banner.webp" srcset="${W}tree-banner.webp 1x, ${W}tree-banner@2x.webp 2x" alt="" decoding="async"></picture>`;
    const lightsA = `<img class="xmb-pc xmb-lights a" style="${at}" src="${W}tree-banner-lights-a.svg" alt="" decoding="async">`;
    const lightsB = `<img class="xmb-pc xmb-lights b" style="${at}" src="${W}tree-banner-lights-b.svg" alt="" decoding="async">`;
    const star = `<img class="xmb-pc xmb-star" style="${at}" src="${W}tree-banner-star.svg" alt="" decoding="async">`;
    const bells = piece('xmb-bells', 10, 16, 64, 46, `<defs>${GOLD(`${gt}b`)}</defs>
      <path d="M30 26 c-12 0 -14 12 -14 22 l-4 6 h36 l-4 -6 c0 -10 -2 -22 -14 -22z" fill="url(#${gt}b)"/><circle cx="30" cy="57" r="4" fill="#B7832F"/>
      <path d="M54 18 c-10 0 -12 10 -12 18 l-3 5 h30 l-3 -5 c0 -8 -2 -18 -12 -18z" fill="url(#${gt}b)"/><circle cx="54" cy="44" r="3.4" fill="#B7832F"/>
      <path d="M30 22 c-10 -8 -18 -2 -10 4 c-8 6 4 10 10 0 c6 10 18 6 10 0 c8 -6 0 -12 -10 -4z" fill="#D7263D"/>`);
    const ribbon = `<div class="xmb-pc xmb-ribbon" style="left:0;top:${pct(246, VH)};width:100%;height:${pct(58, VH)}"><svg viewBox="0 0 840 58" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs><linearGradient id="${gt}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF5964"/><stop offset=".5" stop-color="#D7263D"/><stop offset="1" stop-color="#8E0E1A"/></linearGradient></defs>
      <path d="${RIB}" fill="url(#${gt}r)"/></svg></div>`;
    const gifts = `${giftPiece(232, 232, 44, 34, '#C1121F', '#F2C14E', 'g1', 0)}${giftPiece(282, 222, 52, 44, '#E9C46A', '#B5121B', 'g2', 0.5)}${giftPiece(340, 240, 36, 26, '#F4F1EA', '#C1121F', 'g3', 1.0)}`;
    const opened = `${piece('xmb-rays', 216, 50, 180, 170, `<defs><linearGradient id="${gt}y" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFE8A3" stop-opacity=".85"/><stop offset="1" stop-color="#FFE8A3" stop-opacity="0"/></linearGradient></defs>
        <path d="M300 214 L250 60 L282 60 Z M300 214 L318 54 L350 62 Z M300 214 L372 96 L392 120 Z M300 214 L222 104 L240 84 Z" fill="url(#${gt}y)"/>`)}
      ${piece('xmb-obox', 262, 210, 76, 58, `<rect x="266" y="214" width="68" height="50" rx="4" fill="#C1121F"/><rect x="266" y="214" width="24" height="50" rx="4" fill="#fff" opacity=".14"/><rect x="296" y="214" width="8" height="50" fill="#F2C14E"/>`)}
      ${piece('xmb-lid', 254, 150, 92, 34, `<rect x="258" y="168" width="84" height="14" rx="3" fill="#E63946"/><rect x="296" y="168" width="8" height="14" fill="#F2C14E"/>
        <path d="M300 168 c-14 -16 -28 -6 -16 0z M300 168 c14 -16 28 -6 16 0z" fill="#F2C14E"/>`)}`;
    return `<div class="xmb-stage">${base}${treeImg}${star}${lightsA}${lightsB}${bells}${ribbon}${claimed ? opened : gifts}</div>`;
  }
  const SPARKS = [[8, 18, 0], [22, 70, 0.8], [38, 30, 1.6], [56, 12, 0.4], [64, 62, 2.1], [78, 24, 1.2], [88, 74, 2.6], [94, 40, 0.2], [46, 82, 1.9]];
  function fxHtml() {
    const snow = Array.from({ length: 16 }, (_, i) => {
      const x = (i * 47) % 100; const dur = 7 + ((i * 13) % 7); const del = -((i * 1.7) % dur); const sz = 2 + (i % 3) * 1.4; const sway = (i % 2 ? 1 : -1) * (6 + (i % 5) * 3);
      return `<i class="xmb-flake" style="--x:${x}%;--t:${dur}s;--dl:${del.toFixed(1)}s;--s:${sz}px;--sw:${sway}px;--o:${(0.45 + (i % 4) * 0.14).toFixed(2)}"></i>`;
    }).join('');
    const sparks = SPARKS.map(([x, y, d]) => `<svg class="xmb-spark" style="--x:${x}%;--y:${y}%;--d:${d}s" viewBox="-12 -12 24 24"><circle r="7" fill="#FFE29A" opacity=".28"/><path d="M0 -11 Q1.4 -1.4 11 0 Q1.4 1.4 0 11 Q-1.4 1.4 -11 0 Q-1.4 -1.4 0 -11Z" fill="#FFE9B0"/></svg>`).join('');
    return `<div class="xmb-fx" aria-hidden="true">${snow}${sparks}</div>`;
  }
  const preview = () => `<figure class="xmb-phone" aria-hidden="true"><span class="xmb-phone-tag">ตัวอย่างธีมจริง</span>
      <picture><source type="image/avif" srcset="assets/events/xmas-theme-preview.avif 2x"><source type="image/webp" srcset="assets/events/xmas-theme-preview-1x.webp 1x, assets/events/xmas-theme-preview.webp 2x">
      <img src="assets/events/xmas-theme-preview-1x.webp" alt="" width="390" height="500" loading="lazy" decoding="async"></picture></figure>`;

  /** HTML ของแบนเนอร์ · opts: { claimed, hitAttrs (เช่น data-evc-cta), compact } */
  function html({ claimed = false, hitAttrs = '', where = 'carousel' } = {}) {
    const label = claimed ? 'คุณได้รับของขวัญคริสต์มาสแล้ว — เปิดคลังธีม' : 'Christmas Magic Words: พิมพ์คำอวยพรคริสต์มาสในแชทโลก รับฟรี! ธีมคริสต์มาส — แตะเพื่อเปิดแชทโลกแล้วพิมพ์คำอวยพร';
    return `<div class="xmb${claimed ? ' is-claimed' : ''} xmb-${esc(where)}" data-xmb>
      <div class="xmb-bg" aria-hidden="true"><i class="xmb-aurora"></i><i class="xmb-bokeh"></i></div>
      <div class="xmb-art" aria-hidden="true">${artHtml(claimed)}${preview()}</div>
      ${fxHtml()}
      <div class="xmb-text" aria-hidden="true">
        <p class="xmb-kicker"><span>Christmas Event</span></p>
        <h3 class="xmb-title" lang="en"><span>CHRISTMAS</span> <span>MAGIC WORDS</span></h3>
        ${claimed ? `<p class="xmb-th">คุณได้รับของขวัญคริสต์มาสแล้ว</p>
          <p class="xmb-reward is-done"><span>ธีมคริสต์มาส อยู่ในคลังธีมของคุณ</span></p>
          <p class="xmb-hint">${ICON('palette', 'icon icon-xs')} แตะเพื่อเปิดคลังธีม</p>`
        : `<p class="xmb-th">พิมพ์คำอวยพรคริสต์มาสในแชทโลก</p>
          <p class="xmb-reward"><span>รับฟรี! ธีมคริสต์มาส</span></p>
          <p class="xmb-sub">เพียงคำอวยพรเดียว ก็รับของขวัญได้ทันที</p>
          <p class="xmb-hint">${ICON('message-circle', 'icon icon-xs')} ต้องมีคำว่า <b lang="en">Merry Christmas</b></p>`}
      </div>
      <button class="xmb-hit" type="button" data-xmb-hit ${hitAttrs} aria-label="${esc(label)}"></button>
    </div>`;
  }

  /* ---------- แอนิเมชัน: หยุดเมื่อพ้นจอ / พารัลแลกซ์ ---------- */
  let io = null;
  const seen = new WeakSet();
  function setPaused(el, paused) {
    el.classList.toggle('xmb-paused', paused);
  }
  function visibleNow(el) { return el._xmbVis && !document.hidden && !el.closest('[inert]'); }
  function bind(root) {
    (root || document).querySelectorAll('[data-xmb]').forEach((el) => {
      if (seen.has(el)) return; seen.add(el);
      setPaused(el, true);
      if (!io && 'IntersectionObserver' in window) {
        io = new IntersectionObserver((ents) => ents.forEach((e) => { e.target._xmbVis = e.isIntersecting; setPaused(e.target, !visibleNow(e.target)); }), { threshold: 0.15 });
      }
      if (io) io.observe(el); else { el._xmbVis = true; setPaused(el, false); }
      const sizeVar = () => el.style.setProperty('--xmb-h', `${el.clientHeight || 300}px`);
      sizeVar();
      if ('ResizeObserver' in window) new ResizeObserver(sizeVar).observe(el);
      let raf = 0;
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || reduce()) return;
        const r = el.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width - 0.5; const py = (e.clientY - r.top) / r.height - 0.5;
        if (raf) return;
        raf = requestAnimationFrame(() => { raf = 0; el.style.setProperty('--px', px.toFixed(3)); el.style.setProperty('--py', py.toFixed(3)); });
      });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--px', 0); el.style.setProperty('--py', 0); });
    });
  }
  // สไลด์ที่ถูกซ่อน (inert) ใน carousel / แท็บถูกซ่อน → หยุด
  const recheck = () => document.querySelectorAll('[data-xmb]').forEach((el) => setPaused(el, !visibleNow(el)));
  document.addEventListener('visibilitychange', recheck);
  new MutationObserver((ms) => { if (ms.some((m) => m.attributeName === 'inert')) recheck(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['inert'] });

  /* ---------- สถานะ + การกด ---------- */
  async function status(force) {
    if (ST.status && !force) return ST.status;
    if (!ST.loading) ST.loading = App().api('/christmas/magic-words').then((r) => { ST.status = r; return r; }).finally(() => { ST.loading = null; });
    return ST.loading;
  }
  async function activate({ claimed } = {}) {
    if (claimed) { if (window.location.hash === '#/profile/settings') App().navigateTo('profile'); else window.location.hash = '#/profile/settings'; setTimeout(() => { const t = document.getElementById('theme-premium'); if (t) t.scrollIntoView({ block: 'center', behavior: reduce() ? 'auto' : 'smooth' }); }, 400); return; }
    if (!window.EQWorldChat) return;
    const s = ST.status || {};
    await window.EQWorldChat.open({ hint: 'พิมพ์คำอวยพรที่มีคำว่า Merry Christmas' });   // ผู้เล่นพิมพ์เอง (ไม่เติมข้อความให้)
    if (!document.getElementById('gc-input') && document.getElementById('gcp')) {
      App().toast('แชทโลกตั้งเป็น "Quick Chat เท่านั้น" — ปิดตัวเลือกนี้ในการตั้งค่าแชทก่อน แล้วพิมพ์คำอวยพรที่มีคำว่า Merry Christmas', 'info');
    }
  }
  /** แชทโลกส่งสำเร็จและได้รางวัล (จากเซิร์ฟเวอร์ r.magic.granted) */
  function celebrate(magic) {
    ST.status = Object.assign({}, ST.status || {}, { claimed: true });
    if (window.EQApp && App().syncThemes) { try { App().syncThemes(); } catch (_) { /* - */ } }
    const ov = document.createElement('div');
    ov.className = 'modal-overlay ev-modal xmb-modal';
    const burst = Array.from({ length: 16 }, (_, k) => {
      const ang = (k / 16) * Math.PI * 2;
      return `<span class="ev-gift-spark xmb-gs" style="--dx:${(Math.cos(ang) * 130).toFixed(0)}px;--dy:${(Math.sin(ang) * 105 - 30).toFixed(0)}px;--d:${(k % 4) * 60}ms;--c:${['#F2C14E', '#E63946', '#FFFFFF', '#2E8B57'][k % 4]}"></span>`;
    }).join('');
    ov.innerHTML = `<div class="modal-card ev-gift xmb-gift-card" aria-labelledby="xmb-gift-title">
      <div class="ev-gift-stage" aria-hidden="true">
        ${burst}
        <svg class="ev-gift-box" viewBox="0 0 120 110">
          <g class="ev-gift-lid"><rect x="14" y="30" width="92" height="20" rx="4" fill="#E63946"/><rect x="54" y="30" width="12" height="20" fill="#F2C14E"/>
            <path d="M60 30 C44 10 30 22 42 30z M60 30 C76 10 90 22 78 30z" fill="#F2C14E"/></g>
          <rect x="20" y="50" width="80" height="54" rx="4" fill="#B5121B"/><rect x="54" y="50" width="12" height="54" fill="#F2C14E"/>
        </svg>
        <div class="ev-gift-reveal xmb-reveal"><picture><source type="image/avif" srcset="assets/events/xmas-theme-preview.avif"><img src="assets/events/xmas-theme-preview-1x.webp" alt="" width="390" height="500"></picture></div>
      </div>
      <p class="ev-kicker" lang="en">Christmas Magic Words</p>
      <h2 id="xmb-gift-title">ได้รับธีมคริสต์มาส</h2>
      <p class="ev-note">ขอบคุณสำหรับคำอวยพร! ธีม${esc((magic && magic.themeName) || 'คริสต์มาส')}เป็นของคุณถาวร บันทึกในบัญชีแล้ว เปลี่ยนธีมได้ทุกเมื่อที่ โปรไฟล์ → การแสดงผล</p>
      <button class="btn btn-primary btn-block" type="button" data-autofocus data-xmb-gift="use">${ICON('palette')} ใช้ธีมคริสต์มาส</button>
      <button class="btn btn-secondary btn-block" type="button" data-xmb-gift="keep">${ICON('library')} เก็บไว้ในคลังธีม</button>
    </div>`;
    document.body.appendChild(ov);
    App().makeDialog(ov, { label: 'ได้รับรางวัลธีมคริสต์มาส' });
    if (window.EQAudio) { try { window.EQAudio.sfx('gift_open'); setTimeout(() => window.EQAudio.sfx('xmas_magic'), 650); } catch (_) { /* - */ } }
    requestAnimationFrame(() => requestAnimationFrame(() => ov.querySelector('.ev-gift').classList.add('opened')));
    ov.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-xmb-gift]'); if (!b) return;
      if (b.dataset.xmbGift === 'use') {
        try { if (App().syncThemes) await App().syncThemes(); } catch (_) { /* - */ }
        App().applyTheme((magic && magic.themeId) || 'christmas-2026', { save: true, celebrate: true });
        App().toast('เปลี่ยนเป็นธีมคริสต์มาสแล้ว', 'success');
      } else App().toast('เก็บธีมคริสต์มาสไว้ในคลังธีมแล้ว เลือกใช้ได้ที่ โปรไฟล์ → การแสดงผล', 'success');
      ov.remove();
    });
    // อัปเดตแบนเนอร์เป็นสถานะ "รับแล้ว"
    if (window.EQLobby && window.EQLobby.refresh) { try { window.EQLobby.refresh(); } catch (_) { /* - */ } }
    mountAll();
  }

  /* ---------- หน้ากิจกรรมคริสต์มาส ---------- */
  function paint(host, s) {
    if (!s || !s.active) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    host.innerHTML = html({ claimed: s.claimed, where: 'hub' });
    bind(host);
  }
  async function mount(host, force) {
    if (!host) return;
    if (ST.status && !force) { paint(host, ST.status); return; }
    try { paint(host, await status(true)); } catch (_) { host.innerHTML = ''; host.hidden = true; }
  }
  function mountAll() { document.querySelectorAll('[data-xmb-host]').forEach((h) => mount(h)); }
  // ลาก/ปัดบนแบนเนอร์ (เลื่อนหน้า ปัดสไลด์) ไม่นับเป็นการกด — ทั้งแบนเนอร์เป็นปุ่มเดียว จึงต้องกันคลิกหลังลาก
  let down = null;
  document.addEventListener('pointerdown', (e) => { down = e.target.closest && e.target.closest('[data-xmb-hit]') ? { x: e.clientX, y: e.clientY } : null; }, true);
  document.addEventListener('click', (e) => {
    const h = e.target.closest && e.target.closest('[data-xmb-hit]');
    if (h && down && e.detail > 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { e.preventDefault(); e.stopImmediatePropagation(); }
    down = null;
  }, true);
  document.addEventListener('click', (e) => {
    const hit = e.target.closest && e.target.closest('[data-xmb-hit]');
    if (!hit || hit.dataset.evcCta !== undefined) return;   // ใน carousel ให้ eventcarousel.js จัดการ (กันกดตอนปัด)
    activate({ claimed: hit.closest('.xmb').classList.contains('is-claimed') });
  });

  window.EQMagicBanner = { html, bind, mount, activate, celebrate, status, _st: () => ST };
})();
