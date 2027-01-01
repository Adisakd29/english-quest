/*
  v1.36.0 ระบบฉายา (หน้าเว็บ) — window.EQTitle
  · html(title, cls)  ป้ายฉายา (ข้อความผ่าน esc เสมอ) — style: 'admin' (ผู้ดูแลระบบ) · 'xmas' (Christmas Spirit) · 'newyear' (v1.42.0 New Year Spark) · 'rank1'–'rank7' (v1.36.1 ฉายาขั้นตามเลเวล) · null (ปกติ)
  · openPicker(onDone) กล่องเลือกฉายาที่จะแสดง (ข้อมูลจาก /api/titles · เลือกแล้วส่ง /api/titles/equip — เซิร์ฟเวอร์ตรวจสิทธิ์)
*/
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => App().escapeHtml(String(s === null || s === undefined ? '' : s));
  const ICON = (n, c = 'icon') => (window.EQG && window.EQG.icon ? window.EQG.icon(n, c) : '');
  const ICON_OF = { admin: 'shield-check', xmas: 'snowflake', newyear: 'party-popper', ny2570: 'clock', rank1: 'sprout', rank2: 'book-open', rank3: 'compass', rank4: 'star', rank5: 'graduation-cap', rank6: 'medal', rank7: 'crown', boss: 'swords', frost: 'snowflake', mode1: 'medal', mode2: 'award', mode3: 'star', mode4: 'trophy', mode5: 'gem', feat: 'target', secret: 'sparkles' };   // v1.42.0 (แพตช์เดิม) + แพลทินัม · เพชร · ฉายาท้าทาย   // v1.39.0 + ฉายาล้มบอส + ฉายาประจำโหมด (ทองแดง/เงิน/ทอง)

  /** ป้ายฉายา: title = { name, style } | null */
  function html(title, cls = '') {
    if (!title || !title.name) return '';
    const st = Object.prototype.hasOwnProperty.call(ICON_OF, title.style) ? title.style : '';   // style จากรายการที่รู้จักเท่านั้น (ไม่ต่อ class จากข้อมูลตรง ๆ)
    return `<span class="eq-title${st ? ` title-style-${st}` : ''}${cls ? ` ${cls}` : ''}" title="ฉายา: ${esc(title.name)}">${ICON(ICON_OF[st] || 'award', 'icon icon-xs')}<span>${esc(title.name)}</span>${st === 'xmas' || st === 'newyear' || st === 'ny2570' ? ICON('sparkles', 'icon icon-xs title-spark') : ''}</span>`;
  }

  let busy = false;
  async function openPicker(onDone) {
    let d;
    try { d = await App().api('/titles'); } catch (err) { App().toast(err.message || 'โหลดฉายาไม่สำเร็จ', 'error'); return; }
    const opt = (key, label, sub, preview) => `<label class="tp-opt"><input type="radio" name="tp" value="${esc(key)}"${d.selected === key ? ' checked' : ''}>
      <span class="tp-main">${preview}<small>${esc(sub)}</small></span></label>`;
    const auto = d.items.length ? `แสดงฉายาที่สำคัญที่สุดอัตโนมัติ${d.items.some((x) => x.key === 'admin') ? ' (ฉายาผู้ดูแลระบบก่อน)' : ''}` : 'ยังไม่มีฉายา';
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal-card tp-card"><h2>${ICON('award', 'icon')} เลือกฉายา</h2>
      <p class="page-sub">ฉายาแสดงหลังชื่อในแชทโลก บนโปรไฟล์ และรายชื่อผู้เยี่ยมชม</p>
      <fieldset class="tp-list"><legend class="sr-only">ฉายาที่แสดง</legend>
        ${opt('auto', 'อัตโนมัติ', auto, `<b>อัตโนมัติ</b>`)}
        ${d.items.map((x) => opt(x.key, x.name, x.exclusive ? `${x.source} · เฉพาะผู้ดูแลระบบ` : x.source, html(x))).join('')}
        ${opt('none', 'ไม่แสดงฉายา', 'ซ่อนฉายาทุกที่', '<b>ไม่แสดงฉายา</b>')}
      </fieldset>
      ${(d.bossNext || []).length ? `<div class="tp-boss-next"><p class="page-sub">${ICON('swords', 'icon icon-xs')} ฉายาล้มบอสที่ยังไม่ได้</p><ul>${d.bossNext.map((t) => `<li>${html(t)}<small>${esc(t.how)}</small></li>`).join('')}</ul></div>` : ''}
      ${(d.modeNext || []).length ? `<div class="tp-boss-next tp-mode-next"><p class="page-sub">${ICON('medal', 'icon icon-xs')} ฉายาประจำโหมดที่ใกล้ได้</p><ul>${d.modeNext.map((t) => `<li>${html(t)}<small>${esc(t.how)} · ตอนนี้ ${esc(Number(t.value).toLocaleString('en-US'))}</small><span class="tp-bar" aria-hidden="true"><span style="width:${Math.round(Math.min(1, Number(t.value) / Number(t.n || 1)) * 100)}%"></span></span></li>`).join('')}</ul></div>` : ''}
      ${(d.secrets || []).length ? `<div class="tp-boss-next tp-secrets"><p class="page-sub">${ICON('lock', 'icon icon-xs')} ฉายาลับ · ปลดล็อกแล้ว ${d.secrets.filter((x) => x.owned).length}/${d.secrets.length}</p><ul>${d.secrets.map((t) => (t.owned
        ? `<li class="is-owned">${html(t)}<small>${esc(t.how)}</small></li>`
        : `<li class="is-locked"><span class="tp-secret-q">${ICON('lock', 'icon icon-xs')} ???</span></li>`)).join('')}</ul></div>` : ''}
      ${(d.feats || []).length ? `<details class="tp-boss-next tp-feats"><summary class="page-sub">${ICON('target', 'icon icon-xs')} ฉายาท้าทาย · ได้แล้ว ${d.feats.filter((x) => x.owned).length}/${d.feats.length} <small>(ต้องทำครบทุกเงื่อนไขในข้อนั้น)</small></summary><ul>${d.feats.map((t) => `<li class="${t.owned ? 'is-owned' : ''}">${html(t)}${t.owned ? `<small class="tp-feat-ok">${ICON('circle-check', 'icon icon-xs')} ได้แล้ว</small>` : ''}
        <ul class="tp-reqs">${t.reqs.map((r) => `<li class="${r.done ? 'done' : ''}">${ICON(r.done ? 'circle-check' : 'lock', 'icon icon-xs')}<span>${esc(r.label)}</span><b>${esc(Number(r.value).toLocaleString('en-US'))}/${esc(Number(r.n).toLocaleString('en-US'))}</b></li>`).join('')}</ul></li>`).join('')}</ul></details>` : ''}
      ${d.nextLevelTitle ? `<p class="page-sub tp-next">${ICON('lock', 'icon icon-xs')} ฉายาขั้นถัดไป ${html(d.nextLevelTitle)} เมื่อถึงเลเวล ${esc(d.nextLevelTitle.minLevel)} (ตอนนี้เลเวล ${esc(d.level)})</p>` : ''}
      ${d.items.length ? '' : '<p class="page-sub">ได้ฉายาจาก IPA Quest · Ranked · World Raid หรือร้าน Coin</p>'}
      <div class="av-dialog-actions"><button class="btn btn-primary" type="button" data-tp-ok>${ICON('check', 'icon icon-sm')} บันทึก</button><button class="btn btn-secondary" type="button" data-tp-no>ยกเลิก</button></div></div>`;
    document.body.appendChild(ov);
    App().makeDialog(ov, { label: 'เลือกฉายา' });
    const close = () => ov.remove();
    ov.querySelector('[data-tp-no]').addEventListener('click', close);
    (ov.querySelector('input[name="tp"]:checked') || ov.querySelector('input[name="tp"]')).focus();
    ov.querySelector('[data-tp-ok]').addEventListener('click', async (e) => {
      if (busy) return;
      const key = (ov.querySelector('input[name="tp"]:checked') || {}).value;
      if (!key) return;
      busy = true; e.currentTarget.disabled = true;
      try {
        const r = await App().api('/titles/equip', { method: 'POST', body: { key } });
        close();
        App().toast(key === 'none' ? 'ซ่อนฉายาแล้ว' : r.current ? `แสดงฉายา "${r.current.name}" แล้ว` : 'บันทึกแล้ว', 'success');
        if (onDone) onDone(r);
      } catch (err) { e.currentTarget.disabled = false; App().toast(err.message || 'บันทึกไม่สำเร็จ', 'error'); } finally { busy = false; }
    });
  }

  /*
    v1.39.0 แจ้งฉายาล้มบอสที่เพิ่งได้ (ครั้งเดียว · เซิร์ฟเวอร์ตรวจผลการเล่นล่าสุดเอง) — ตอนเปิดแอป · เปลี่ยนหน้า · กลับมาที่แท็บ (เว้นอย่างน้อย 20 วิ)
  */
  let lastCheck = 0;
  async function checkNew(force = false) {
    if (!force && Date.now() - lastCheck < 20000) return [];
    if (!App() || !App().user) return [];
    lastCheck = Date.now();
    let d;
    try { d = await App().api('/titles/unseen'); } catch (_) { return []; }
    (d.titles || []).forEach((t, i) => setTimeout(() => App().toast(t.secret ? `ปลดล็อกฉายาลับ! ${t.name} — ${t.how} · เปลี่ยนฉายาได้ที่โปรไฟล์` : `ได้ฉายาใหม่: ${t.name} — ${t.how} · เปลี่ยนฉายาได้ที่โปรไฟล์`, 'success', { ms: t.secret ? 9000 : 7000 }), i * 900));
    return d.titles || [];
  }
  window.addEventListener('hashchange', () => checkNew());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNew(); });
  setTimeout(() => checkNew(true), 4000);

  window.EQTitle = { html, openPicker, checkNew };
}());
