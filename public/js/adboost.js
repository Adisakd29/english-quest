/* =====================================================================
   v1.31.0 ดูโฆษณาแลก EXP x2 (window.EQAdBoost) — Google Ad Manager · Rewarded ads for web (GPT)
   - แสดงการ์ดเฉพาะเมื่อเซิร์ฟเวอร์เปิดระบบ (ตั้ง ADS_REWARDED_UNIT) · ไม่มีปุ่ม/โฆษณาปลอม
   - โหลดสคริปต์โฆษณาของ Google เฉพาะตอนผู้ใช้กดเอง (ไม่โหลดตอนเปิดแอป)
   - ทุกคำขอโฆษณา: tagForAgeTreatment = 1 (ผู้ใช้มีเด็กต่ำกว่า 13 ปี) + ไม่ปรับตามบุคคล
   - ขั้นตอนตามนโยบาย Rewarded ads: กดเอง → หาโฆษณา → หน้าต่างบอกรางวัลชัดเจน + ปุ่ม "ไม่ดู" → ดู → ได้รางวัลเมื่อ Google แจ้ง rewardedSlotGranted
   ===================================================================== */
(function () {
  const App = () => window.EQApp;
  const api = (p, o) => App().api(`/ad-boost${p}`, o);
  const ICON = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GPT_SRC = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
  const READY_TIMEOUT_MS = 12000;
  let st = null; let skew = 0; let timer = null; let busy = false;

  const toast = (m, t) => { if (App() && App().toast) App().toast(m, t); };
  const left = () => (st && st.active ? Math.max(0, new Date(st.active.endsAt).getTime() - (Date.now() + skew)) : 0);
  const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function setStatus(r) {
    st = r; skew = r && r.serverTime ? new Date(r.serverTime).getTime() - Date.now() : 0;
    render();
    clearInterval(timer);
    if (left() > 0) timer = setInterval(() => { if (left() <= 0) { clearInterval(timer); refresh(); } else tick(); }, 1000);
  }
  async function refresh() { try { setStatus(await api('')); } catch (_) { /* ไม่มีเน็ต — ซ่อนการ์ดไว้ */ } }

  function cardHtml() {
    if (!st || !st.enabled) return '';
    if (st.active) {
      return `<div class="ab-card is-on" role="status"><span class="ab-ic">${ICON('zap', 'icon icon-sm')}</span>
        <span class="ab-txt"><b>EXP x${esc(st.active.mult)} ทำงานอยู่</b><small>เหลือ <span data-ab-left>${mmss(left())}</span> นาที · ทุกบทเรียนได้ EXP ${esc(st.active.mult)} เท่า</small></span></div>`;
    }
    const can = st.left > 0;
    return `<div class="ab-card"><span class="ab-ic">${ICON('play', 'icon icon-sm')}</span>
      <span class="ab-txt"><b>ดูโฆษณาสั้น ๆ รับ EXP x${esc(st.mult)} นาน ${esc(st.minutes)} นาที</b><small>${can ? `วันนี้เหลือ ${esc(st.left)}/${esc(st.perDay)} ครั้ง · ไม่บังคับดู` : `วันนี้ใช้ครบ ${esc(st.perDay)} ครั้งแล้ว พรุ่งนี้มาใหม่นะ`}</small></span>
      ${can ? `<button class="btn btn-sm ab-go" type="button" data-ab-watch${busy ? ' disabled' : ''}>${busy ? 'กำลังหาโฆษณา…' : 'ดูโฆษณา'}</button>` : ''}</div>`;
  }
  function render() {
    const slot = document.getElementById('home-adboost-slot'); if (!slot) return;
    slot.innerHTML = cardHtml();
    slot.hidden = !slot.innerHTML;
  }
  function tick() { document.querySelectorAll('[data-ab-left]').forEach((el) => { el.textContent = mmss(left()); }); }

  /* ---------- Google Publisher Tag ---------- */
  function loadGpt() {
    if (window.googletag && window.googletag.apiReady) return Promise.resolve(window.googletag);
    return new Promise((ok, no) => {
      window.googletag = window.googletag || { cmd: [] };
      let s = document.querySelector(`script[src="${GPT_SRC}"]`);
      const done = () => window.googletag.cmd.push(() => ok(window.googletag));
      if (!s) { s = document.createElement('script'); s.src = GPT_SRC; s.async = true; s.crossOrigin = 'anonymous'; document.head.appendChild(s); }
      s.addEventListener('load', done, { once: true });
      s.addEventListener('error', () => no(new Error('โหลดโฆษณาไม่ได้ (อาจถูกตัวบล็อกโฆษณาหรือเครือข่ายกันไว้)')), { once: true });
      if (window.googletag.apiReady) done();
    });
  }

  /** หน้าต่างแจ้งรางวัลก่อนดู (ตามนโยบาย: บอกรางวัลชัดเจน + เลือกไม่ดูได้) */
  function askConsent() {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'ab-overlay';
      ov.innerHTML = `<div class="ab-dialog" role="dialog" aria-modal="true" aria-labelledby="ab-t">
        <div class="ab-dialog-ic">${ICON('zap', 'icon icon-lg')}</div>
        <h2 id="ab-t">ดูโฆษณา 1 ตัว รับ EXP x${esc(st.mult)} นาน ${esc(st.minutes)} นาที</h2>
        <p>ดูโฆษณาจนจบ (ส่วนใหญ่ 15–30 วินาที) แล้วทุกบทเรียนได้ EXP ${esc(st.mult)} เท่าเป็นเวลา ${esc(st.minutes)} นาที · ปิดก่อนจบจะไม่ได้รับรางวัล</p>
        <p class="ab-note">ไม่บังคับดู · ไม่มีค่าใช้จ่าย · โฆษณาแสดงแบบเหมาะกับเด็กและไม่ใช้ข้อมูลส่วนตัวของคุณเลือกโฆษณา</p>
        <div class="ab-actions"><button class="btn btn-secondary" type="button" data-ab-no>ไม่ดู</button><button class="btn btn-primary" type="button" data-ab-yes>${ICON('play', 'icon icon-sm')} ดูโฆษณา</button></div>
      </div>`;
      const close = (v) => { ov.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(false); };
      ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-ab-no]')) close(false); else if (e.target.closest('[data-ab-yes]')) close(true); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(ov);
      ov.querySelector('[data-ab-yes]').focus();
    });
  }

  async function watch() {
    if (busy || !st || !st.enabled) return;
    busy = true; render();
    let slot = null; let token = null; let granted = false; let finished = false; let grantP = null;
    const end = async (msg, type) => {
      if (finished) return; finished = true;
      try { if (slot && window.googletag) window.googletag.destroySlots([slot]); } catch (_) { /* - */ }
      if (msg) toast(msg, type);
      // ปิดโฆษณามักมาติดกับ "ได้รางวัล" → รอผลรับรางวัลก่อน แล้วค่อยอ่านสถานะ (กันสถานะเก่าทับ x2 ที่เพิ่งได้)
      if (grantP) await grantP.catch(() => {});
      busy = false;
      await refresh();
    };
    try {
      const s = await api('/start', { method: 'POST' });
      token = s.token;
      const gt = await loadGpt();
      gt.cmd.push(() => {
        slot = gt.defineOutOfPageSlot(s.adUnit, gt.enums.OutOfPageFormat.REWARDED);
        if (!slot) { end('เบราว์เซอร์นี้ยังไม่รองรับโฆษณาแลกรางวัล', 'warn'); return; }
        slot.addService(gt.pubads());
        // ผู้ใช้มีเด็กต่ำกว่า 13 ปี และแอปไม่รู้อายุ → ขอโฆษณาแบบเด็ก + ไม่ปรับตามบุคคล กับทุกคน (ต้องตั้งก่อน enableServices)
        gt.pubads().setPrivacySettings({ tagForAgeTreatment: 1, nonPersonalizedAds: true });
        const readyTimer = setTimeout(() => end('ตอนนี้ยังไม่มีโฆษณา ลองใหม่ภายหลังนะ', 'info'), READY_TIMEOUT_MS);
        gt.pubads().addEventListener('slotRenderEnded', (e) => { if (e.slot === slot && e.isEmpty) { clearTimeout(readyTimer); end('ตอนนี้ยังไม่มีโฆษณา ลองใหม่ภายหลังนะ', 'info'); } });
        gt.pubads().addEventListener('rewardedSlotReady', async (e) => {
          if (e.slot !== slot) return;
          clearTimeout(readyTimer);
          if (await askConsent()) e.makeRewardedVisible();
          else end(null);
        });
        gt.pubads().addEventListener('rewardedSlotGranted', async (e) => {
          if (e.slot !== slot || granted) return;
          granted = true;
          grantP = api('/grant', { method: 'POST', body: { token } });
          try { setStatus(await grantP); toast(`ได้รับ EXP x${st.mult} นาน ${st.minutes} นาทีแล้ว!`, 'success'); } catch (err) { toast(err.message || 'รับรางวัลไม่สำเร็จ', 'error'); }
        });
        gt.pubads().addEventListener('rewardedSlotClosed', (e) => {
          if (e.slot !== slot) return;
          end(granted ? null : 'ปิดโฆษณาก่อนจบ จึงยังไม่ได้รับรางวัล', granted ? null : 'info');
        });
        gt.enableServices();
        gt.display(slot);
      });
    } catch (err) {
      end(err.message || 'ดูโฆษณาไม่สำเร็จ', 'error');
    }
  }

  document.addEventListener('click', (e) => { if (e.target.closest('[data-ab-watch]')) watch(); });
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id === 'screen-home') refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st) refresh(); });

  window.EQAdBoost = { refresh, _state: () => st };
})();
