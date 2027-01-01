/*
  v1.35.0 Christmas Collection 2569 — ส่วนเสริมของร้าน Coin (#/shop) เท่านั้น (ไม่ใช่ร้านใหม่ · ไม่ใช่ร้านพรีเมียม · ไม่ใช้เงินจริง)
  - แบนเนอร์คอลเลกชัน (กดแล้วกรองร้านเป็นคอลเลกชัน "คริสต์มาส 2569") + นับถอยหลังถึงวันปิดขาย (เวลาจากเซิร์ฟเวอร์)
  - ของตกแต่งโปรไฟล์ในคอลเลกชัน (กรอบโปรไฟล์ 2 · พื้นหลังโปรไฟล์ 2 · ฉายา 1) ใช้ API เดิม /api/cosmetics (ราคา/สิทธิ์/ช่วงขายตรวจที่เซิร์ฟเวอร์)
    · ลองดูบนหัวโปรไฟล์ของตัวเองก่อนซื้อ · ซื้อ (ยืนยันก่อน) · ใส่/ถอด
  - ไอเทมอวาตาร์ 19 ชิ้นของคอลเลกชันแสดงผ่านการ์ดร้านเดิม (avatar.js) — ลองสวมด้วยระบบ Preview เดิม
  - ทุกข้อความผ่าน esc · window.EQXmasShop: bannerHtml(sale) · render(box, { onBalance }) · SALE_ID
*/
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => App().escapeHtml(String(s === null || s === undefined ? '' : s));
  const ICON = (n, c = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, c) : '');
  const fmt = (n) => Number(n || 0).toLocaleString('th-TH');
  const coinIco = '<img class="coin-ico" src="/assets/coin/coin-sm.svg" alt="" aria-hidden="true" width="18" height="18">';
  const SALE_ID = 'xmas2569';
  const KIND = { pframe: 'กรอบโปรไฟล์', pbg: 'พื้นหลังโปรไฟล์', title: 'ฉายา' };
  const S = { data: null, busy: false, box: null, opts: {} };

  /** วันที่แบบไทย (พ.ศ.) เวลาไทย */
  function thaiDate(iso) {
    try {
      return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (_) { return ''; }
  }
  function left(iso) {
    const ms = Date.parse(iso) - Date.now();
    if (!(ms > 0)) return 'หมดเวลาขายแล้ว';
    const d = Math.floor(ms / 86400000); const h = Math.floor((ms % 86400000) / 3600000);
    return d > 0 ? `เหลือ ${d} วัน ${h} ชม.` : `เหลือ ${h} ชม. ${Math.floor((ms % 3600000) / 60000)} นาที`;
  }

  /** แบนเนอร์ในร้าน Coin (แสดงเมื่อเปิดขายเท่านั้น) */
  function bannerHtml(sale, active) {
    if (!sale || !sale.open) return '';
    return `<button type="button" class="xs-banner${active ? ' is-active' : ''}" data-collection="${SALE_ID}" aria-pressed="${Boolean(active)}" aria-label="Christmas Collection 2569 — ดูของทั้ง 24 ชิ้น">
      <picture class="xs-banner-art" aria-hidden="true"><source media="(min-width: 700px)" srcset="/img/shop/xmas2569-banner.webp"><img src="/img/shop/xmas2569-banner-sm.webp" alt="" width="800" height="560" decoding="async"></picture>
      <span class="xs-banner-txt">
        <span class="xs-kicker">${ICON('sparkles', 'icon icon-xs')} คอลเลกชันใหม่ · ร้าน Coin</span>
        <b class="xs-title">Christmas Collection 2569</b>
        <span class="xs-sub">เสื้อ · สเวตเตอร์ · ชุดซานต้า · ใบหน้า · หมวก · เครื่องประดับ · กรอบ · พื้นหลัง · เอฟเฟกต์ · ฉายา — 24 ชิ้น</span>
        <span class="xs-meta"><span class="xs-pill">${ICON('clock', 'icon icon-xs')} ขายถึง ${esc(thaiDate(sale.end))} น.</span><span class="xs-pill xs-left" data-xs-left="${esc(sale.end)}">${esc(left(sale.end))}</span></span>
        <span class="xs-cta">${active ? `${ICON('check', 'icon icon-xs')} กำลังดูคอลเลกชันนี้` : `ดูคอลเลกชัน ${ICON('chevron-right', 'icon icon-xs')}`}</span>
      </span></button>`;
  }

  /* ---------------- ของตกแต่งโปรไฟล์ในคอลเลกชัน ---------------- */
  const items = () => (S.data ? S.data.items.filter((x) => x.col === SALE_ID) : []);
  const byId = (id) => (S.data ? S.data.items.find((x) => x.id === id) : null);
  const eqOf = (kind) => (S.data && S.data.equipped ? S.data.equipped[kind] || null : null);
  const frameSvg = (id) => (id ? `<svg class="xs-pf" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><use href="#${esc(id)}"></use></svg>` : '');
  function myPic() {
    const me = App().user || {};
    return window.EQG ? window.EQG.avatar(me.avatar, me.avatarImage || null, '', me.id) : '';
  }
  function titleChip(name, style) {
    if (!name) return '';
    return style === 'xmas'
      ? `<span class="xs-title-chip title-style-xmas">${ICON('snowflake', 'icon icon-xs')} <span>${esc(name)}</span>${ICON('sparkles', 'icon icon-xs title-spark')}</span>`
      : style === 'newyear'
        ? `<span class="xs-title-chip title-style-newyear">${ICON('party-popper', 'icon icon-xs')} <span>${esc(name)}</span>${ICON('sparkles', 'icon icon-xs title-spark')}</span>`
        : `<span class="xs-title-chip">${ICON('award', 'icon icon-xs')} ${esc(name)}</span>`;
  }
  /** ตัวอย่างหัวโปรไฟล์: ของที่เลือก + ของที่ใส่อยู่จริง (ตรงกับที่คนอื่นเห็น) */
  function heroPreview(it, size = '') {
    const me = App().user || {};
    const pbg = it && it.kind === 'pbg' ? it.id : eqOf('pbg');
    const pf = it && it.kind === 'pframe' ? it.id : eqOf('pframe');
    const t = it && it.kind === 'title' ? titleChip(it.nameTh, it.style) : titleChip(S.data && S.data.title, S.data && S.data.titleStyle);
    return `<div class="xs-hero ${size}${pbg ? ' has-pbg' : ''}"${pbg ? ` data-pbg="${esc(pbg)}"` : ''}>
      <span class="xs-hero-pic">${myPic()}${frameSvg(pf)}</span>
      <span class="xs-hero-txt"><b>${esc(me.username || '')}</b>${t}${me.level ? `<small>เลเวล ${fmt(me.level)}</small>` : ''}</span></div>`;
  }
  function thumb(it) {
    if (it.kind === 'pbg') return `<span class="xs-thumb xs-thumb-pbg pbg-thumb" data-pbg="${esc(it.id)}"></span>`;
    if (it.kind === 'pframe') return `<span class="xs-thumb xs-thumb-pf"><span class="xs-thumb-pic">${myPic()}</span>${frameSvg(it.id)}</span>`;
    return `<span class="xs-thumb xs-thumb-title">${titleChip(it.nameTh, it.style)}</span>`;
  }
  function state(it) {
    if (eqOf(it.kind) === it.id) return { cls: 'is-eq', html: `${ICON('check', 'icon icon-xs')} ${it.kind === 'pframe' ? 'ใส่อยู่' : 'ใช้อยู่'}` };
    if (it.owned) return { cls: 'is-own', html: `${ICON('circle-check', 'icon icon-xs')} มีแล้ว` };
    return { cls: 'is-price', html: `${coinIco} ${fmt(it.price)}` };
  }
  function actionBtns(it, big = false) {
    const b = big ? '' : ' btn-sm';
    if (eqOf(it.kind) === it.id) return `<button class="btn btn-secondary${b}" type="button" data-xs-equip="" data-xs-kind="${esc(it.kind)}">${ICON('x', 'icon icon-xs')} ${it.kind === 'pbg' ? 'คืนค่าเริ่มต้น' : 'ถอด'}</button>`;
    if (it.owned) return `<button class="btn btn-primary${b}" type="button" data-xs-equip="${esc(it.id)}" data-xs-kind="${esc(it.kind)}">${ICON('check', 'icon icon-xs')} ${it.kind === 'pframe' ? 'ใส่' : 'ใช้'}</button>`;
    const short = it.price - (S.data.balance || 0);
    return `<button class="btn btn-primary${b}" type="button" data-xs-buy="${esc(it.id)}"${short > 0 ? ' disabled aria-disabled="true"' : ''} aria-label="ซื้อ ${esc(it.nameTh)} ราคา ${it.price} Coins">${coinIco} ซื้อ ${fmt(it.price)}</button>`
      + (short > 0 && big ? `<small class="sh-short">Coin ไม่พอ — ต้องการอีก ${fmt(short)} Coins (ยังลองดูได้ฟรี)</small>` : '');
  }
  function card(it) {
    const st = state(it);
    return `<article class="sh-card xs-cos-card r-${esc(it.rarity)}${it.owned ? ' is-owned' : ''}" role="listitem">
      <div class="sh-card-pic xs-card-pic">${thumb(it)}</div>
      <div class="sh-card-body"><h3>${esc(it.nameTh)}</h3><p class="sh-card-cat">${esc(KIND[it.kind] || '')} · ธีม คริสต์มาส 2569</p>
        <div class="sh-card-tags"><span class="cos-rar r-${esc(it.rarity)}">${esc(it.rarityTh || '')}</span>${it.kind === 'pframe' && it.anim ? `<span class="av-state st-owned">${ICON('sparkles', 'icon icon-xs')} มีแอนิเมชัน</span>` : ''}</div>
        <p class="sh-price xs-st ${st.cls}">${st.html}</p></div>
      <div class="sh-card-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-xs-try="${esc(it.id)}" aria-label="ลองดู ${esc(it.nameTh)} บนโปรไฟล์ของคุณ">${ICON('eye', 'icon icon-xs')} ลองดู</button>
        ${actionBtns(it)}</div></article>`;
  }
  function paint() {
    if (!S.box) return;
    const list = items();
    if (!list.length) { S.box.innerHTML = ''; return; }
    S.box.innerHTML = `<h2 class="xs-h2">${ICON('frame', 'icon icon-sm')} ตกแต่งโปรไฟล์ในคอลเลกชัน <small>กรอบ · พื้นหลัง · ฉายา — คนอื่นเห็นบนโปรไฟล์ของคุณ</small></h2>
      <div class="xs-hero-wrap">${heroPreview(null)}<small>โปรไฟล์ของคุณตอนนี้ (ตรงกับที่คนอื่นเห็น)</small></div>
      <div class="sh-grid xs-cos-grid" role="list">${list.map(card).join('')}</div>`;
    if (window.EQAvatar && window.EQAvatar.hydrate) window.EQAvatar.hydrate(S.box);
  }
  async function load() { S.data = await App().api('/cosmetics'); }

  async function render(box, opts = {}) {
    S.box = box; S.opts = opts;
    if (!box) return;
    box.innerHTML = '<p class="cos-loading" role="status">กำลังโหลดของตกแต่งโปรไฟล์…</p>';
    try {
      if (window.EQCos && window.EQCos.ensureSprite) await window.EQCos.ensureSprite();
      await load();
    } catch (err) { box.innerHTML = `<p class="cos-error" role="alert">${esc(err.message || 'โหลดไม่สำเร็จ')}</p>`; return; }
    paint();
  }

  /* ---------------- ลองดู / ซื้อ / ใส่ ---------------- */
  function dialog(html, label) {
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal-card av-dialog xs-dialog">${html}</div>`;
    document.body.appendChild(ov);
    App().makeDialog(ov, { label });
    if (window.EQAvatar && window.EQAvatar.hydrate) window.EQAvatar.hydrate(ov);
    return ov;
  }
  function tryOn(it) {
    const ov = dialog(`<h2>${ICON('eye', 'icon')} ลองดู: ${esc(it.nameTh)}</h2>
      ${heroPreview(it, 'is-big')}
      <p class="page-sub">${esc(KIND[it.kind])} · ${it.kind === 'title' ? 'แสดงใต้ชื่อบนโปรไฟล์และรายชื่อผู้เยี่ยมชม' : it.kind === 'pframe' ? 'แสดงรอบรูปโปรไฟล์ทุกที่ (แชท อันดับ โปรไฟล์)' : 'แสดงที่หัวโปรไฟล์ของคุณ'} · ยังไม่บันทึกจนกว่าจะซื้อ/ใส่</p>
      <div class="av-dialog-actions" data-xs-dlg-act>${actionBtns(it, true)}<button class="btn btn-secondary" type="button" data-xs-close>ปิด</button></div>`, `ลองดู ${it.nameTh}`);
    ov.querySelector('[data-xs-close]').addEventListener('click', () => ov.remove());
    ov.addEventListener('click', (e) => onAction(e, ov));
    const f = ov.querySelector('[data-xs-buy]:not([disabled]),[data-xs-equip]') || ov.querySelector('[data-xs-close]'); f.focus();
  }
  function confirmBuy(it, parentOv) {
    const bal = S.data.balance || 0; const after = bal - it.price;
    const ov = dialog(`<h2>ยืนยันการซื้อ</h2>
      <div class="sh-confirm-item xs-confirm-item">${thumb(it)}<div><b>${esc(it.nameTh)}</b><small>${esc(KIND[it.kind])} · Christmas Collection 2569</small></div></div>
      <dl class="sh-sum"><div><dt>ราคา</dt><dd>${coinIco} ${fmt(it.price)}</dd></div><div><dt>Coin ตอนนี้</dt><dd>${fmt(bal)}</dd></div>
        <div class="${after < 0 ? 'is-neg' : ''}"><dt>หลังซื้อ</dt><dd>${after < 0 ? `ไม่พอ (ขาด ${fmt(-after)})` : fmt(after)}</dd></div></dl>
      <p class="page-sub">ของตกแต่งเท่านั้น ไม่มีผลต่อ EXP / Rank / คะแนน · ซื้อแล้วเป็นของคุณถาวร (แม้หมดช่วงขาย)</p>
      <div class="av-dialog-actions"><button class="btn btn-primary" type="button" data-xs-ok ${after < 0 ? 'disabled' : ''}>${coinIco} ซื้อเลย</button><button class="btn btn-secondary" type="button" data-xs-no>ยกเลิก</button></div>`, `ยืนยันการซื้อ ${it.nameTh}`);
    ov.querySelector('[data-xs-no]').addEventListener('click', () => ov.remove());
    const ok = ov.querySelector('[data-xs-ok]');
    (after < 0 ? ov.querySelector('[data-xs-no]') : ok).focus();
    ok.addEventListener('click', async () => {
      if (S.busy) return; S.busy = true; ok.disabled = true;
      try {
        const r = await App().api('/cosmetics/purchase', { method: 'POST', body: { itemId: it.id } });
        it.owned = true; S.data.balance = r.balance;
        if (S.opts.onBalance) S.opts.onBalance(r.balance);
        if (window.EQAvatar && window.EQAvatar.checkCoins) window.EQAvatar.checkCoins();
        ov.querySelector('.modal-card').innerHTML = `<h2 class="sh-done-title">${ICON('circle-check', 'icon')} ซื้อสำเร็จ!</h2>${heroPreview(it, 'is-big')}
          <p class="page-sub">${esc(it.nameTh)} เป็นของคุณแล้ว · Coin คงเหลือ ${fmt(r.balance)}</p>
          <div class="av-dialog-actions"><button class="btn btn-primary" type="button" data-xs-equip="${esc(it.id)}" data-xs-kind="${esc(it.kind)}">${ICON('check', 'icon icon-sm')} ${it.kind === 'pframe' ? 'ใส่เลย' : 'ใช้เลย'}</button><button class="btn btn-secondary" type="button" data-xs-no>ภายหลัง</button></div>`;
        if (window.EQAvatar && window.EQAvatar.hydrate) window.EQAvatar.hydrate(ov);
        ov.querySelector('[data-xs-no]').addEventListener('click', () => ov.remove());
        ov.addEventListener('click', (e) => onAction(e, ov));
        ov.querySelector('[data-xs-equip]').focus();
        if (parentOv) parentOv.remove();
        paint();
      } catch (err) {
        ok.disabled = false; App().toast(err.message || 'ซื้อไม่สำเร็จ', 'error');
        if (err.code === 'ALREADY_OWNED') { it.owned = true; ov.remove(); paint(); }
        if (err.code === 'SALE_ENDED' || err.code === 'SALE_NOT_STARTED') { ov.remove(); if (parentOv) parentOv.remove(); }
      } finally { S.busy = false; }
    });
  }
  async function equip(kind, itemId, ov) {
    if (S.busy) return; S.busy = true;
    try {
      await App().api('/cosmetics/equip', { method: 'POST', body: { kind, itemId: itemId || null } });
      await load();   // ฉายา: ใส่แล้วแทนฉายาเดิม — โหลดสถานะจริงจากเซิร์ฟเวอร์
      const me = App().user;
      if (kind === 'pframe' && me && window.EQAvatar && window.EQAvatar.refreshLook) window.EQAvatar.refreshLook(me.id);
      App().toast(itemId ? `${kind === 'pframe' ? 'ใส่' : 'ใช้'}${KIND[kind]}แล้ว — คนอื่นเห็นบนโปรไฟล์ของคุณ` : `ถอด${KIND[kind]}แล้ว`, 'success');
      if (ov) ov.remove();
      paint();
    } catch (err) { App().toast(err.message || 'ทำรายการไม่สำเร็จ', 'error'); } finally { S.busy = false; }
  }
  function onAction(e, ov) {
    const t = e.target.closest('[data-xs-try],[data-xs-buy],[data-xs-equip]');
    if (!t) return false;
    if (t.dataset.xsTry) { const it = byId(t.dataset.xsTry); if (it) tryOn(it); return true; }
    if (t.dataset.xsBuy) { const it = byId(t.dataset.xsBuy); if (it && !t.disabled) confirmBuy(it, ov); return true; }
    if (t.hasAttribute('data-xs-equip')) { equip(t.dataset.xsKind, t.dataset.xsEquip || null, ov); return true; }
    return false;
  }
  document.addEventListener('click', (e) => { if (S.box && S.box.contains(e.target)) onAction(e, null); });
  // นับถอยหลังบนแบนเนอร์ (ทุก 1 นาที)
  setInterval(() => { document.querySelectorAll('[data-xs-left]').forEach((n) => { n.textContent = left(n.dataset.xsLeft); }); }, 60000);

  /** ยอด Coin เปลี่ยนจากที่อื่น (เช่น ซื้อชุดอวาตาร์) → ปุ่มซื้อของตกแต่งอัปเดตตาม */
  function setBalance(n) { if (S.data && S.data.balance !== n) { S.data.balance = n; if (S.box && S.box.isConnected && S.box.dataset.on === '1') paint(); } }

  window.EQXmasShop = { SALE_ID, bannerHtml, render, setBalance, _state: S };
}());
