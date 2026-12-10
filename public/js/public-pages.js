/* v1.33.0 หน้าสาธารณะ: ปุ่มฟังเสียง (เสียงอ่านในเครื่อง — ไม่ส่งข้อมูลออกนอกเครื่อง) · ไม่มีเบราว์เซอร์รองรับ = ซ่อนปุ่ม */
(function () {
  'use strict';
  if (!('speechSynthesis' in window)) return;
  document.querySelectorAll('[data-say]').forEach((b) => { b.hidden = false; });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-say]');
    if (!b) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(b.getAttribute('data-say'));
      u.lang = 'en-US'; u.rate = 0.9;
      window.speechSynthesis.speak(u);
    } catch (_) { /* อ่านไม่ได้ก็ไม่เป็นไร */ }
  });
}());
