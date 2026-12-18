/* =====================================================================
   v1.32.0 พื้นหลังโปรไฟล์ — window.EQPbg
   - หัวโปรไฟล์ของเจ้าของ (.pf-hero): ปุ่ม "เปลี่ยนพื้นหลัง" → แถบเลือกใต้หัวโปรไฟล์ · แตะแล้วเห็นตัวอย่างบนหัวโปรไฟล์จริงทันที
     ปุ่ม "ใช้พื้นหลังนี้" (ของที่มีแล้ว) · "ซื้อ" (ยังไม่มี → ถามก่อน → ซื้อแล้วถาม "ใช้เลย / ไว้ทีหลัง" ไม่ใส่ให้เอง) · "คืนค่าเริ่มต้น" (ฟรี)
   - บันทึกที่บัญชี (users.profile_bg ผ่าน /api/cosmetics/equip kind=pbg) → อุปกรณ์อื่นเห็นเหมือนกัน
   - ร้าน (#/frames แท็บ "พื้นหลังโปรไฟล์") ใช้ buyFlow เดียวกัน
   - ราคา/สิทธิ์/ยอด Coin ตรวจที่เซิร์ฟเวอร์ (ซื้อซ้ำ/หลายแท็บไม่หักซ้ำ: 409 ALREADY_OWNED)
   - v1.33.0 แสดงฉายาที่สวมใต้ชื่อบนหัวโปรไฟล์ (ไม่มีการอัปโหลดภาพเอง — ใช้เฉพาะพื้นหลังจากร้าน)
   ===================================================================== */
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => App().escapeHtml(String(s === null || s === undefined ? '' : s));
  const ICON = (n, c = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, c) : '');
  const fmt = (n) => Number(n || 0).toLocaleString('th-TH');
  const coinIco = '<img class="coin-ico" src="/assets/coin/coin-sm.svg" alt="" aria-hidden="true" width="16" height="16">';
  const P = { data: null, open: false, sel: null, busy: false };

  const items = () => (P.data ? P.data.items.filter((x) => x.kind === 'pbg') : []);
  const byId = (id) => items().find((x) => x.id === id) || null;
  const equipped = () => (P.data ? P.data.equipped.pbg || null : null);
  async function load() { P.data = await App().api('/cosmetics'); return P.data; }
  function syncCoins(balance) {
    if (balance === null || balance === undefined) return;
    document.querySelectorAll('[data-coin-balance]').forEach((n) => { n.textContent = fmt(balance); });
    if (window.EQAvatar && window.EQAvatar.checkCoins) window.EQAvatar.checkCoins();
  }
  /** ใส่พื้นหลังให้หัวโปรไฟล์ (null = ค่าเริ่มต้น) */
  function apply(el, id) {
    if (!el) return;
    if (id) el.setAttribute('data-pbg', id); else el.removeAttribute('data-pbg');
    el.classList.toggle('has-pbg', Boolean(id));
  }
  const hero = () => document.querySelector('#screen-profile .pf-hero');

  async function equip(id) {
    await App().api('/cosmetics/equip', { method: 'POST', body: { kind: 'pbg', itemId: id || null } });
    if (P.data) P.data.equipped.pbg = id || null;
    apply(hero(), id || null);
    App().toast(id ? `ใช้พื้นหลัง "${byId(id) ? byId(id).nameTh : ''}" แล้ว — เห็นเหมือนกันทุกอุปกรณ์` : 'คืนค่าพื้นหลังเริ่มต้นแล้ว', 'success');
  }

  /** ยืนยันการซื้อ → ซื้อ → ถาม "ใช้เลย / ไว้ทีหลัง" (ไม่ใส่ให้อัตโนมัติ) · onDone(res) ให้หน้าที่เรียกวาดใหม่ */
  async function buyFlow(it, onDone) {
    if (!it || P.busy) return;
    if (!P.data) { try { await load(); } catch (err) { App().toast(err.message || 'โหลดไม่สำเร็จ', 'error'); return; } }
    const bal = P.data ? P.data.balance : 0;
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal-card pbg-dialog">
      <h2>ซื้อพื้นหลังโปรไฟล์</h2>
      <div class="pbg-thumb pbg-dialog-thumb" data-pbg="${esc(it.id)}" aria-hidden="true"></div>
      <p><b>${esc(it.nameTh)}</b> · ${coinIco} <b>${fmt(it.price)}</b> Coin</p>
      <p class="pbg-dialog-sub">คงเหลือหลังซื้อ ${fmt(bal - it.price)} Coin · ของตกแต่งล้วน ไม่มีผลกับ EXP หรือคะแนน</p>
      <div class="pbg-dialog-btns"><button class="btn btn-primary btn-block" type="button" data-pbgd-buy>${ICON('shopping-bag', 'icon icon-sm')} ซื้อ ${fmt(it.price)} Coin</button>
      <button class="btn btn-secondary btn-block" type="button" data-pbgd-cancel>ยกเลิก</button></div></div>`;
    document.body.appendChild(ov);
    App().makeDialog(ov, { label: `ซื้อพื้นหลัง ${it.nameTh}`, closeButton: false });
    const close = () => ov.remove();
    ov.querySelector('[data-pbgd-cancel]').addEventListener('click', close);
    const buyBtn = ov.querySelector('[data-pbgd-buy]');
    buyBtn.addEventListener('click', async () => {
      if (P.busy) return;
      P.busy = true; buyBtn.disabled = true; buyBtn.setAttribute('aria-busy', 'true');
      let res = null;
      try {
        res = await App().api('/cosmetics/purchase', { method: 'POST', body: { itemId: it.id } });
      } catch (err) {
        if (err.code === 'ALREADY_OWNED') res = { itemId: it.id, alreadyOwned: true };   // ซื้อไว้แล้ว (อีกแท็บ/กดซ้ำ) — ไม่หัก Coin ซ้ำ
        else { App().toast(err.message || 'ซื้อไม่สำเร็จ', 'error'); P.busy = false; buyBtn.disabled = false; buyBtn.removeAttribute('aria-busy'); return; }
      }
      P.busy = false;
      if (P.data && res.balance !== undefined) P.data.balance = res.balance;
      const own = byId(it.id); if (own) { own.owned = true; own.via = own.via || 'purchase'; }
      syncCoins(res.balance);
      // ถามว่าจะใช้เลยไหม
      ov.querySelector('.modal-card').innerHTML = `<h2>${ICON('circle-check', 'icon')} ${res.alreadyOwned ? 'คุณมีพื้นหลังนี้แล้ว' : 'ซื้อแล้ว!'}</h2>
        <div class="pbg-thumb pbg-dialog-thumb" data-pbg="${esc(it.id)}" aria-hidden="true"></div>
        <p><b>${esc(it.nameTh)}</b> อยู่ในคลังพื้นหลังของคุณแล้ว${res.alreadyOwned ? ' (ไม่หัก Coin ซ้ำ)' : ''}</p>
        <div class="pbg-dialog-btns"><button class="btn btn-primary btn-block" type="button" data-pbgd-use>${ICON('check', 'icon icon-sm')} ใช้เลย</button>
        <button class="btn btn-secondary btn-block" type="button" data-pbgd-later>ไว้ทีหลัง</button></div>`;
      ov.querySelector('[data-pbgd-later]').addEventListener('click', () => { close(); if (onDone) onDone({ used: false }); });
      ov.querySelector('[data-pbgd-use]').addEventListener('click', async () => {
        try { await equip(it.id); close(); if (onDone) onDone({ used: true }); } catch (err) { App().toast(err.message || 'ใช้ไม่สำเร็จ', 'error'); }
      });
      ov.querySelector('[data-pbgd-use]').focus();
    });
    buyBtn.focus();
  }

  /* ---------------- แถบเปลี่ยนพื้นหลังบนหน้าโปรไฟล์ ---------------- */
  function panel() { return document.getElementById('pbg-panel'); }
  function card(it) {
    const id = it ? it.id : '';
    const on = (P.sel || '') === id;
    const isEq = (equipped() || '') === id;
    const tag = isEq ? `<span class="pbg-st is-eq">${ICON('check', 'icon icon-xs')} กำลังใช้งาน</span>`
      : !it ? '<span class="pbg-st is-own">ฟรี</span>'
        : it.owned ? '<span class="pbg-st is-own">ซื้อแล้ว</span>' : `<span class="pbg-st is-price">${coinIco}${fmt(it.price)}</span>`;
    return `<button type="button" class="pbg-card${on ? ' is-sel' : ''}" data-pbg-pick="${esc(id)}" aria-pressed="${on}" aria-label="${esc(it ? it.nameTh : 'ค่าเริ่มต้น (หมู่บ้าน)')}${isEq ? ' · กำลังใช้งาน' : ''}">
      <span class="pbg-thumb${it ? '' : ' is-default'}"${it ? ` data-pbg="${esc(id)}"` : ''} aria-hidden="true"></span>
      <span class="pbg-name">${esc(it ? it.nameTh : 'ค่าเริ่มต้น (หมู่บ้าน)')}</span>${tag}</button>`;
  }
  function renderPanel() {
    const el = panel(); if (!el) return;
    if (!P.open) { el.innerHTML = ''; el.hidden = true; return; }
    const list = items();
    const owned = list.filter((x) => x.owned); const shop = list.filter((x) => !x.owned && x.source === 'shop');
    const it = P.sel ? byId(P.sel) : null;
    const isEq = (equipped() || null) === (P.sel || null);
    let main;
    if (isEq) main = `<span class="pbg-now">${ICON('check', 'icon icon-sm')} ${it ? 'กำลังใช้พื้นหลังนี้' : 'กำลังใช้พื้นหลังเริ่มต้น'}</span>`;
    else if (!it || it.owned) main = `<button class="btn btn-primary" type="button" data-pbg-use>${ICON('check', 'icon icon-sm')} ใช้พื้นหลังนี้</button>`;
    else {
      const short = it.price - (P.data.balance || 0);
      main = `<button class="btn btn-primary" type="button" data-pbg-buy ${short > 0 ? 'disabled' : ''}>${ICON('shopping-bag', 'icon icon-sm')} ซื้อ ${coinIco} ${fmt(it.price)}</button>
        ${short > 0 ? `<small class="pbg-short">Coin ไม่พอ (ขาดอีก ${fmt(short)})</small>` : ''}`;
    }
    el.hidden = false;
    el.innerHTML = `<div class="pbg-bar"><p class="pbg-bar-t" id="pbg-title">${ICON('image', 'icon icon-sm')} ตัวอย่าง: <b>${esc(it ? it.nameTh : 'ค่าเริ่มต้น (หมู่บ้าน)')}</b> <small>แสดงบนหัวโปรไฟล์ด้านบน · คนอื่นเห็นตามสิทธิ์ "โปรไฟล์" ในการตั้งค่าความเป็นส่วนตัว</small></p>
        <div class="pbg-bar-act">${main}
          ${equipped() ? `<button class="btn btn-secondary" type="button" data-pbg-reset>${ICON('rotate-ccw', 'icon icon-sm')} คืนค่าเริ่มต้น</button>` : ''}
          <button class="btn btn-secondary" type="button" data-pbg-close>${ICON('x', 'icon icon-sm')} ปิด</button></div></div>
      <h3 class="pbg-h">คลังพื้นหลังของฉัน</h3>
      <div class="pbg-grid" role="group" aria-label="คลังพื้นหลังของฉัน">${card(null)}${owned.map(card).join('')}</div>
      ${shop.length ? `<h3 class="pbg-h">ในร้าน <small>ยอด ${coinIco}${fmt(P.data.balance)}</small></h3><div class="pbg-grid" role="group" aria-label="พื้นหลังในร้าน">${shop.map(card).join('')}</div>` : ''}`;
  }
  function preview(id) { P.sel = id || null; apply(hero(), P.sel); renderPanel(); }
  async function openPicker() {
    if (P.busy) return;
    try { await load(); } catch (err) { App().toast(err.message || 'โหลดไม่สำเร็จ', 'error'); return; }
    P.open = true; P.sel = equipped();
    renderPanel();
    const b = document.querySelector('[data-pbg-open]'); if (b) b.setAttribute('aria-expanded', 'true');
    const el = panel(); if (el) { el.scrollIntoView({ block: 'nearest' }); const f = el.querySelector('.pbg-card.is-sel') || el.querySelector('.pbg-card'); if (f) f.focus({ preventScroll: true }); }
  }
  function closePicker() {
    P.open = false; apply(hero(), equipped()); renderPanel();
    const b = document.querySelector('[data-pbg-open]'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus({ preventScroll: true }); }
  }
  /** หน้าโปรไฟล์ของฉัน: ใส่พื้นหลังที่บันทึกไว้ + ปุ่มเปลี่ยนพื้นหลัง */
  async function mountProfile() {
    const h = hero(); if (!h) return;
    if (!h.querySelector('[data-pbg-open]')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pbg-open'; b.setAttribute('data-pbg-open', ''); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'pbg-panel');
      b.innerHTML = `${ICON('image', 'icon icon-sm')}<span>เปลี่ยนพื้นหลัง</span>`;
      h.appendChild(b);
    }
    if (!panel()) { const p = document.createElement('section'); p.id = 'pbg-panel'; p.className = 'pbg-panel'; p.hidden = true; p.setAttribute('aria-label', 'เปลี่ยนพื้นหลังโปรไฟล์'); h.insertAdjacentElement('afterend', p); }
    P.open = false; renderPanel();
    try { await load(); } catch (_) { return; }
    apply(h, equipped());
    renderTitle(h);
  }
  // v1.33.0 ฉายาใต้ชื่อบนหัวโปรไฟล์ · v1.36.0 ป้ายรวม (EQTitle) + ปุ่มเลือกฉายา (ฉายาผู้ดูแลระบบ / IPA / ร้าน / Ranked / Raid)
  function renderTitle(h) {
    const name = document.getElementById('profile-name');
    if (!name || !window.EQTitle) return;
    let row = h.querySelector('.pf-title-row');
    if (!row) { row = document.createElement('div'); row.className = 'pf-title-row'; name.insertAdjacentElement('afterend', row); }
    const title = P.data && P.data.title ? { name: P.data.title, style: P.data.titleStyle || null } : null;
    row.innerHTML = `${window.EQTitle.html(title, 'pf-title')}<button type="button" class="pf-title-edit" data-pf-title-edit>${ICON('award', 'icon icon-xs')} ${title ? 'เปลี่ยนฉายา' : 'ตั้งฉายา'}</button>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pf-title-edit]');
    if (!b || !window.EQTitle) return;
    window.EQTitle.openPicker(async () => { try { await load(); } catch (_) { return; } const h = hero(); if (h) renderTitle(h); });
  });

  // ทางเข้าร้าน "พื้นหลังโปรไฟล์" (จากร้านค้า Avatar)
  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('[data-pbg-shop]')) return;
    if (window.EQCos && window.EQCos._state) window.EQCos._state.tab = 'pbg';
    App().navigateTo('frames');
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-pbg-open],[data-pbg-pick],[data-pbg-use],[data-pbg-buy],[data-pbg-reset],[data-pbg-close]');
    if (!t || !t.closest('#screen-profile')) return;
    if (t.hasAttribute('data-pbg-open')) { if (P.open) closePicker(); else openPicker(); return; }
    if (t.hasAttribute('data-pbg-close')) { closePicker(); return; }
    if (t.dataset.pbgPick !== undefined) {
      preview(t.dataset.pbgPick || null);
      const again = panel().querySelector(`[data-pbg-pick="${CSS.escape(t.dataset.pbgPick)}"]`); if (again) again.focus({ preventScroll: true });
      return;
    }
    if (P.busy) return;
    if (t.hasAttribute('data-pbg-use')) {
      P.busy = true;
      equip(P.sel).then(() => { P.busy = false; renderPanel(); }).catch((err) => { P.busy = false; App().toast(err.message || 'ใช้ไม่สำเร็จ', 'error'); });
      return;
    }
    if (t.hasAttribute('data-pbg-reset')) {
      P.busy = true;
      equip(null).then(() => { P.busy = false; P.sel = null; renderPanel(); }).catch((err) => { P.busy = false; App().toast(err.message || 'คืนค่าไม่สำเร็จ', 'error'); });
      return;
    }
    if (t.hasAttribute('data-pbg-buy')) {
      buyFlow(byId(P.sel), () => { apply(hero(), P.open ? P.sel : equipped()); renderPanel(); });
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && P.open && !document.querySelector('.modal-overlay') && document.activeElement && document.activeElement.closest('#pbg-panel')) closePicker(); });

  window.EQPbg = { apply, mountProfile, buyFlow, equip, load, _state: P };
}());
