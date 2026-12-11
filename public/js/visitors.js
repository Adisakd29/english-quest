/* =====================================================================
   v1.33.0 ผู้เข้าชมโปรไฟล์ — window.EQVisitors (หน้าโปรไฟล์ของฉันเท่านั้น)
   - การ์ด "ใครมาส่องโปรไฟล์": รูปผู้เข้าชมล่าสุด 3 คนแบบวงกลมซ้อน (พร้อมกรอบที่สวม) · จำนวนคนไม่ซ้ำใน 30 วัน ·
     จุด/ตัวเลขผู้เข้าชมใหม่ที่ยังไม่ได้ดู · ว่าง = Empty State · ปิดการตั้งค่า = บอกวิธีเปิด
   - "ดูทั้งหมด": Modal (จอใหญ่) / Bottom Sheet (มือถือ) · โหลดทีละ 20 คน (เลื่อนถึงท้ายโหลดต่อ + ปุ่มโหลดเพิ่ม)
     รูป+กรอบ · ชื่อ · ฉายา · เลเวล · แรงก์ (ตามสิทธิ์ของผู้เข้าชม) · เวลาเข้าชมล่าสุด · ปุ่มดูโปรไฟล์
   - ข้อมูลทั้งหมดจาก /api/profile/visitors* (เซิร์ฟเวอร์ตรวจว่าเป็นเจ้าของจาก token)
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => App().escapeHtml(String(s === null || s === undefined ? '' : s));
  const ICON = (n, c = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, c) : '');
  const fmt = (n) => Number(n || 0).toLocaleString('th-TH');
  const V = { sum: null, loading: false, sheet: null };

  function ago(iso) {
    const t = new Date(iso).getTime(); if (!t) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'เมื่อสักครู่';
    if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
    if (s < 86400) return `${Math.floor(s / 3600)} ชั่วโมงที่แล้ว`;
    const d = Math.floor(s / 86400);
    if (d === 1) return 'เมื่อวาน';
    if (d < 7) return `${d} วันที่แล้ว`;
    return new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
  }
  const pic = (v, cls = '') => `<span class="vis-av ${cls}">${window.EQG ? window.EQG.avatar(v.avatar, v.avatarImage || null, '', v.id) : ''}</span>`;
  const box = () => document.getElementById('vis-card');

  function ensureBox() {
    let el = box();
    if (el) return el;
    const anchor = document.getElementById('pbg-panel') || document.querySelector('#screen-profile .pf-hero');
    if (!anchor) return null;
    el = document.createElement('section');
    el.id = 'vis-card'; el.className = 'vis-card'; el.setAttribute('aria-labelledby', 'vis-title');
    anchor.insertAdjacentElement('afterend', el);
    return el;
  }
  function skeleton(el) {
    el.innerHTML = `<div class="vis-row" aria-busy="true"><span class="vis-stack">${'<span class="vis-av vis-skel"></span>'.repeat(3)}</span>
      <span class="vis-text"><span class="vis-skel vis-skel-line"></span><span class="vis-skel vis-skel-line is-short"></span></span></div><span class="sr-only" role="status">กำลังโหลดผู้เข้าชม…</span>`;
  }
  function render() {
    const el = ensureBox(); if (!el) return;
    const s = V.sum;
    const head = (extra = '') => `<h2 class="vis-title" id="vis-title">${ICON('eye', 'icon icon-sm')} ใครมาส่องโปรไฟล์${extra}</h2>`;
    if (!s) { skeleton(el); return; }
    if (!s.enabled) {
      el.innerHTML = `${head()}<div class="vis-empty">${ICON('eye-off', 'icon icon-lg')}<p>ปิด "ประวัติผู้เข้าชมโปรไฟล์" อยู่ — การเข้าชมของคุณไม่ถูกบันทึก และคุณจะไม่เห็นผู้เข้าชมของตัวเองเช่นกัน</p>
        <button class="btn btn-secondary btn-sm" type="button" data-vis-privacy>${ICON('shield-check', 'icon icon-sm')} ตั้งค่าความเป็นส่วนตัว</button></div>`;
      return;
    }
    if (!s.total) {
      el.innerHTML = `${head()}<div class="vis-empty">
        <span class="vis-empty-art" aria-hidden="true"><span></span><span></span><span></span></span>
        <p><b>ยังไม่มีใครแวะมา</b><br>แชร์ชื่อผู้ใช้ให้เพื่อน หรือขึ้นกระดานอันดับ แล้วผู้เข้าชมจะปรากฏที่นี่</p></div>`;
      return;
    }
    const badge = s.unseen ? `<span class="vis-new" aria-label="ผู้เข้าชมใหม่ ${s.unseen} คน">${s.unseen > 99 ? '99+' : fmt(s.unseen)} ใหม่</span>` : '';
    el.innerHTML = `${head(badge)}
      <button class="vis-row vis-open" type="button" data-vis-all aria-label="ดูผู้เข้าชมทั้งหมด${s.unseen ? ` (ใหม่ ${s.unseen} คน)` : ''}">
        <span class="vis-stack" aria-hidden="true">${s.recent.map((v, i) => pic(v, `vis-s${i}${v.isNew ? ' is-new' : ''}`)).join('')}</span>
        <span class="vis-text"><b>${fmt(s.uniqueWindow)} คน</b> <small>ใน ${s.windowDays} วันที่ผ่านมา (ไม่นับซ้ำ)</small>
          <small class="vis-last">ล่าสุด: ${esc(s.recent[0].username)} · ${esc(ago(s.recent[0].lastAt))}</small></span>
        <span class="vis-all">ดูทั้งหมด ${ICON('chevron-right', 'icon icon-sm')}</span></button>`;
  }
  async function mount() {
    const el = ensureBox(); if (!el) return;
    if (!V.sum) skeleton(el);
    if (V.loading) return;
    V.loading = true;
    try { V.sum = await App().api('/profile/visitors/summary'); } catch (err) {
      el.innerHTML = `<h2 class="vis-title" id="vis-title">${ICON('eye', 'icon icon-sm')} ใครมาส่องโปรไฟล์</h2><p class="vis-err">${esc(err.message || 'โหลดไม่สำเร็จ')} <button class="link-btn" type="button" data-vis-retry>ลองใหม่</button></p>`;
      V.loading = false; return;
    }
    V.loading = false;
    render();
  }

  /* ---------------- รายชื่อทั้งหมด ---------------- */
  function rowHtml(v) {
    return `<li class="vis-item${v.isNew ? ' is-new' : ''}">${pic(v, 'vis-item-av')}
      <span class="vis-item-main"><span class="vis-item-head"><b class="vis-item-name">${esc(v.username)}</b>${v.isNew ? '<span class="vis-dot" role="img" aria-label="ใหม่"></span>' : ''}</span>
        ${v.title ? (v.titleStyle === 'xmas' ? `<small class="vis-item-title title-style-xmas">${ICON('snowflake', 'icon icon-xs')} <span>${esc(v.title)}</span></small>` : `<small class="vis-item-title">${ICON('award', 'icon icon-xs')} ${esc(v.title)}</small>`) : ''}
        <span class="vis-item-chips">${v.level ? `<span class="vis-chip">เลเวล ${fmt(v.level)}</span>` : ''}${v.rank ? `<span class="vis-chip is-rank">${ICON('trophy', 'icon icon-xs')} ${esc(v.rank)}</span>` : ''}${v.friend ? '<span class="vis-chip is-friend">เพื่อน</span>' : ''}</span>
        <small class="vis-item-time">${ICON('clock', 'icon icon-xs')} ${esc(ago(v.lastAt))}${v.count > 1 ? ` · ${fmt(v.count)} ครั้ง` : ''}</small></span>
      <button class="btn btn-secondary btn-sm vis-item-go" type="button" data-vis-go="${Number(v.id)}" aria-label="ดูโปรไฟล์ ${esc(v.username)}">ดูโปรไฟล์</button></li>`;
  }
  async function openAll() {
    if (V.sheet) return;
    const ov = document.createElement('div');
    ov.className = 'modal-overlay vis-overlay';
    ov.innerHTML = `<div class="modal-card vis-sheet" role="document"><span class="vis-grab" aria-hidden="true"></span>
      <header class="vis-sheet-head"><h2>${ICON('eye', 'icon')} ผู้เข้าชมโปรไฟล์</h2>
        <button class="vis-x" type="button" data-vis-close aria-label="ปิด">${ICON('x', 'icon')}</button></header>
      <p class="vis-sheet-sub">เรียงจากล่าสุด · เห็นได้เฉพาะคุณ · เก็บไว้ 180 วัน · คนที่บล็อกกันจะไม่แสดง</p>
      <ol class="vis-list" aria-live="polite"></ol>
      <div class="vis-more"><span class="vis-sentinel" aria-hidden="true"></span></div></div>`;
    document.body.appendChild(ov);
    App().makeDialog(ov, { label: 'ผู้เข้าชมโปรไฟล์', closeButton: false });
    const list = ov.querySelector('.vis-list'); const more = ov.querySelector('.vis-more');
    const st = { next: null, busy: false, done: false };
    V.sheet = ov;
    const close = () => { if (io) io.disconnect(); ov.remove(); V.sheet = null; const b = document.querySelector('[data-vis-all]'); if (b) b.focus({ preventScroll: true }); };
    async function page() {
      if (st.busy || st.done) return;
      st.busy = true;
      if (!list.children.length) list.innerHTML = '<li class="vis-item vis-skel-item"><span class="vis-av vis-skel"></span><span class="vis-text"><span class="vis-skel vis-skel-line"></span><span class="vis-skel vis-skel-line is-short"></span></span></li>'.repeat(4);
      try {
        const r = await App().api(`/profile/visitors?limit=20${st.next ? `&cursor=${encodeURIComponent(st.next)}` : ''}`);
        list.querySelectorAll('.vis-skel-item').forEach((n) => n.remove());
        list.insertAdjacentHTML('beforeend', r.visitors.map(rowHtml).join(''));
        st.next = r.next; st.done = !r.next;
        if (!list.children.length) list.innerHTML = '<li class="vis-empty">ยังไม่มีผู้เข้าชม</li>';
        more.querySelector('.vis-loadmore') && more.querySelector('.vis-loadmore').remove();
        if (!st.done) more.insertAdjacentHTML('beforeend', '<button class="btn btn-secondary btn-sm vis-loadmore" type="button" data-vis-more>โหลดเพิ่ม</button>');
        else if (list.children.length > 20) more.insertAdjacentHTML('beforeend', '<p class="vis-end">ครบแล้ว</p>');
      } catch (err) {
        list.querySelectorAll('.vis-skel-item').forEach((n) => n.remove());
        App().toast(err.message || 'โหลดไม่สำเร็จ', 'error');
      }
      st.busy = false;
    }
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) page(); }, { root: ov.querySelector('.vis-sheet') }) : null;
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-vis-close]')) { close(); return; }
      if (e.target.closest('[data-vis-more]')) { page(); return; }
      const go = e.target.closest('[data-vis-go]');
      if (go) { close(); if (window.EQAvatar) window.EQAvatar.openPlayer(Number(go.dataset.visGo)); }
    });
    await page();
    if (io) io.observe(ov.querySelector('.vis-sentinel'));
    ov.querySelector('[data-vis-close]').focus({ preventScroll: true });
    // เปิดดูแล้ว = รับทราบผู้เข้าชมใหม่
    App().api('/profile/visitors/seen', { method: 'POST', body: {} }).then(() => {
      if (V.sum) { V.sum.unseen = 0; (V.sum.recent || []).forEach((v) => { v.isNew = false; }); render(); }
    }).catch(() => {});
  }
  window.addEventListener('hashchange', () => { if (V.sheet) { V.sheet.remove(); V.sheet = null; } });

  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    if (e.target.closest('[data-vis-all]')) { e.preventDefault(); e.stopPropagation(); openAll(); return; }
    if (e.target.closest('[data-vis-retry]')) mount();
    if (e.target.closest('[data-vis-privacy]')) App().navigateTo('privacy');
  }, true);

  window.EQVisitors = { mount, openAll, ago, _state: V };
}());
