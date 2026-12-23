/*
  v1.35.0 Admin: ช่วงขายคอลเลกชันตามเทศกาลในร้าน Coin (Christmas Collection 2569) — /api/admin/season-sale (requireAdmin ฝั่งเซิร์ฟเวอร์)
  ปรับวันสิ้นสุด (เวลาไทย) · บันทึก audit log · ไม่กระทบของที่ผู้เล่นซื้อไปแล้ว (เป็นของถาวร)
*/
(function () {
  'use strict';
  const App = () => window.EQApp;
  const esc = (s) => App().escapeHtml(String(s === null || s === undefined ? '' : s));
  // ISO → ค่า datetime-local เวลาไทย (UTC+7 ไม่มีเวลาออมแสง)
  const toLocal = (iso) => { if (!iso) return ''; const d = new Date(Date.parse(iso) + 7 * 3600000); return d.toISOString().slice(0, 16); };
  const fromLocal = (v) => (v ? `${v}:00+07:00` : null);
  const th = (iso) => (iso ? new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const ST = { open: 'กำลังขาย', ended: 'หมดช่วงขาย', upcoming: 'ยังไม่เริ่ม' };
  async function load() {
    const root = document.getElementById('admin-ssale-root'); if (!root) return;
    root.innerHTML = '<p role="status">กำลังโหลด…</p>';
    let d;
    try { d = await App().api('/admin/season-sale'); } catch (err) { root.innerHTML = `<p role="alert">${esc(err.message)}</p>`; return; }
    root.innerHTML = d.sales.map((s) => `<form class="admin-ssale-form" data-ssale="${esc(s.saleId)}">
        <p><b>${esc(s.nameTh)}</b> · สถานะ: <b>${esc(ST[s.status] || s.status)}</b> · ขายถึง ${esc(th(s.end))}</p>
        <label>เริ่มขาย (เวลาไทย · เว้นว่าง = เปิดทันที)<input type="datetime-local" name="start" value="${esc(toLocal(s.start))}"></label>
        <label>สิ้นสุด (เวลาไทย)<input type="datetime-local" name="end" value="${esc(toLocal(s.end))}" required></label>
        <button class="btn btn-primary" type="submit">บันทึกช่วงขาย</button>
        <small>ของที่ผู้เล่นซื้อแล้วเป็นของถาวร ไม่ถูกกระทบ · หมดช่วงขาย = ซื้อใหม่ไม่ได้และร้านซ่อนชิ้นที่ยังไม่มี</small></form>`).join('')
      + (d.log.length ? `<details><summary>ประวัติการแก้ไข (${d.log.length})</summary><ul>${d.log.map((l) => `<li>${esc(th(l.created_at))} · ${esc(l.username || '-')} · ${esc(l.target_ref)} → ถึง ${esc(th(l.details && l.details.after && l.details.after.end))}</li>`).join('')}</ul></details>` : '');
  }
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-ssale]'); if (!f) return;
    e.preventDefault();
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      await App().api(`/admin/season-sale/${encodeURIComponent(f.dataset.ssale)}`, { method: 'PUT', body: { start: fromLocal(f.start.value), end: fromLocal(f.end.value) } });
      App().toast('บันทึกช่วงขายแล้ว', 'success'); load();
    } catch (err) { btn.disabled = false; App().toast(err.message, 'error'); }
  });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'admin-ssale' && e.target.open) load(); }, true);
}());
